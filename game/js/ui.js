// Everything on the page around the 3D view.
import Chart from './chart.js';
import { $, copies, face, link, make, picture, times } from './dom.js';
import { HEROES } from './heroes.js';
import { PLACES } from './places.js';
import { dayText, SIGNS } from './school.js';
import { clamp, inText } from './util.js';
import { hardship } from './web.js';

const TITLE = document.title;
const SCREENS = ['title', 'map', 'select', 'play'];
const HEART = '<path d="M12 20.5S3.2 15 3.2 8.9A4.6 4.6 0 0 1 12 7.2a4.6 4.6 0 0 1 8.8 1.7C20.8 15 12 20.5 12 20.5z"/>';
const ICONS = {
  bite: '<path d="M3 8.5c5-4.5 13-4.5 18 0l-2.2 3-2.4-2.6-2.3 2.8-2.1-2.9-2.1 2.9-2.3-2.8-2.4 2.6zM4.5 15.5c4.7 4 10.3 4 15 0"/>',
  strike: '<path d="M3 6c4-2.5 7.5-1.5 9 1l9 10.5-11-6.7C7 11.5 4 10 3 6z"/><path d="M7 6.3v.1"/>',
  tongue: '<path d="M3 7c4-4 10-4 13 0M3 7c2 4 6 5 9 4.5 5-.8 8 1.5 7.5 4.5-.4 2.6-4 2.8-4.5.4"/>',
  sip: '<path d="M12 21v-8M12 13c-5 .5-7.500-2-8-7 3 0 4.500 1 5.500 3C9.800 6.500 10.500 4.500 12 3c1.500 1.500 2.200 3.500 2.500 6 1-2 2.500-3 5.500-3-.5 5-3 7.500-8 7z"/>',
  click: '<path d="M4 12h2.500M9 9v6M12.500 6.500v11M16 4v16M19.500 8.500v7"/>',
  dance: '<path d="M12 7v11M12 9C10 4 4 3 3.500 6.500S8 13 12 12.500c4 .5 8-2.500 8.500-6S14 4 12 9zM12 12.500c-3.500 0-6 2-5 4.500s4 1.500 5-1c1 2.500 4 3.500 5 1s-1.500-4.500-5-4.500z"/>',
  dive: '<path d="M3 6c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0M12 10v10M7.5 15.5L12 20l4.5-4.5"/>',
  rise: '<path d="M3 19c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0M12 15V4M7.5 8.5L12 4l4.5 4.5"/>',
  run: '<path d="M4 6l6 6-6 6M12 6l6 6-6 6"/>',
  fly: '<path d="M2 9c4-4 8-2.5 10 3 2-5.5 6-7 10-3-3.5-.5-6 1-7 4.5L12 19l-3-5.5C8 10 5.5 8.5 2 9z"/>',
  leap: '<path d="M3 19C5 8 14 4 20 12M20 12l.5-6M20 12l-6-1"/>',
  call: '<path d="M4 9.5v5h3.5l5 4V5.5l-5 4zM16 9a4.5 4.5 0 0 1 0 6M18.7 6.3a8.5 8.5 0 0 1 0 11.4"/>',
  put: '<path d="M12 3v11M7.500 10L12 14.500 16.500 10M4 20h16"/>',
  shutter: '<path d="M3 7.500h4L8.500 5h7L17 7.500h4v12H3z"/><circle cx="12" cy="13" r="4"/>',
  throw: '<path d="M3 19C5 9 12 5 19 11M19 11l.500-5M19 11l-5-.500"/><circle cx="19.500" cy="17" r="2"/>',
  focus: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><circle cx="12" cy="12" r="2.500"/>',
  done: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  near: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21M7.500 10.500h6M10.500 7.500v6"/>',
  wide: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21M7.500 10.500h6"/>',
  eye: '<path d="M2.500 12s3.500-6 9.500-6 9.500 6 9.500 6-3.500 6-9.500 6-9.500-6-9.500-6z"/><circle cx="12" cy="12" r="2.600"/>',
  sleep: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
};

Object.values(HEROES).forEach((h) => Object.assign(ICONS, h.icons));

export default class Ui {
  constructor(guide) {
    Object.assign(this, { guide, text: {}, faces: {}, left: {} });
    ['copyDay', 'copyLost'].forEach((id) => copies($(id), () => dayText(this.diary, guide)));
    new ResizeObserver(() => { this.zoom = Number(window.getComputedStyle(document.documentElement).getPropertyValue('--zoom')) || 1; this.boxes = null; }).observe(document.documentElement);
  }

  /** Shows one screen. Whoever comes back finds the focus where it was, whoever comes for the first time at the heading. */
  view(name) {
    const { view } = document.body.dataset;
    if ($(view)?.contains(document.activeElement)) this.left[view] = document.activeElement;
    document.body.dataset.view = name;
    $('hud').inert = name !== 'play';
    ['title', 'map', 'select'].forEach((s) => { $(s).inert = s !== name; });
    const heading = $(`${name}Title`);
    document.title = heading ? `${heading.textContent} ${TITLE}` : TITLE;
    if (name === 'play') { document.activeElement?.blur(); return; }
    if (view === name) return;
    const back = SCREENS.indexOf(name) < SCREENS.indexOf(view) && this.left[name]?.isConnected;
    (back ? this.left[name] : heading ?? $('play')).focus({ preventScroll: true });
  }

  on(id, act) { $(id).addEventListener('click', act); }

  /** Changes a text only when it differs, so that the page is not laid out again every frame. */
  put(id, value) { if (this.text[id] !== value) { this.text[id] = value; $(id).textContent = value; } }

  open(id) { if (!$(id).open) $(id).showModal(); }

  close(id) { if ($(id).open) $(id).close(); }

  /** What to show while the world is loading: a picture of the place. */
  photo(id) { $('photo').style.backgroundImage = `url(data/pictures/place_${id}.webp)`; }

  live(on) { document.body.classList.toggle('live', on); }

  busy(share, text) {
    const on = share !== null;
    $('loading').hidden = !on;
    document.body.classList.toggle('busy', on);
    if (!on) return;
    $('bar').style.transform = `scaleX(${clamp(share)})`;
    if (text) this.put('loadText', text);
  }

  // ---- map and choice ----
  map(coast, act) {
    const all = Object.values(PLACES);
    const chart = new Chart($('chart'), coast, all, act);
    const light = (id) => { chart.light(id); $('places').querySelectorAll('.place').forEach((e) => e.classList.toggle('on', e.dataset.place === id)); };
    chart.onOver = light;
    $('places').replaceChildren(...all.map((p) => {
      const card = make('button', { type: 'button', className: 'place' }, make('img', { src: `data/pictures/place_${p.id}_small.webp`, alt: '', width: 280, height: 210 }), make('span', {}, make('b', { textContent: p.name }), make('em', { textContent: p.line }), make('small', { textContent: p.site }), make('span', { className: 'faces' }, ...p.animals.map((id) => picture(id, 30)))));
      card.dataset.place = p.id;
      card.addEventListener('click', () => act(p.id));
      ['pointerenter', 'focus'].forEach((e) => card.addEventListener(e, () => light(p.id)));
      ['pointerleave', 'blur'].forEach((e) => card.addEventListener(e, () => light(null)));
      return make('li', {}, card);
    }));
  }

  choose(ids, act) {
    $('animals').style.setProperty('--row', ids.length > 5 ? Math.ceil(ids.length / 2) : ids.length);
    const [legend] = $('animals').children;
    $('animals').replaceChildren(legend, ...ids.map((id) => {
      const input = make('input', { type: 'radio', name: 'animal', value: id });
      input.addEventListener('change', () => act(id));
      return make('label', { className: 'animal' }, input, make('span', { className: 'ring' }, picture(id, 72)), make('b', { textContent: this.guide[id].name }));
    }));
  }

  chosen(id, place, web) {
    const a = this.guide[id];
    const hard = hardship(id, place, web);
    $('animals').querySelector(`[value=${id}]`).checked = true;
    $('selectPlace').textContent = place.name;
    $('selectName').textContent = a.name;
    $('selectSci').textContent = a.sci;
    $('selectLives').textContent = HEROES[id].lives;
    $('selectHard').replaceChildren(make('i', { className: `level l${hard.level}`, ariaHidden: 'true', innerHTML: '<i></i><i></i><i></i>' }), `${hard.word}.`);
    $('selectWhy').textContent = hard.why;
    $('selectSize').textContent = a.size;
    $('selectEats').textContent = a.eats;
    $('selectFears').textContent = HEROES[id].fears;
  }

  /** Where heading and card leave room for the animal: from and to as shares of the height, and the right edge of the card as a share of the width. */
  room() { const card = $('card').getBoundingClientRect(); const { innerWidth: w, innerHeight: h } = window; return [$('card').previousElementSibling.getBoundingClientRect().bottom / h, card.top / h, card.right / w]; }

  // ---- while playing ----
  begin(id) {
    $('face').src = face(id);
    this.now = {};
    this.text = {};
    $('find').classList.remove('show');
    $('cheer').classList.remove('show');
    this.hint(null);
  }

  /** One of the three action buttons. */
  button(id, icon, label, { off = false, want = false, hidden = false } = {}) {
    const key = `${icon}${label}${off}${want}${hidden}`;
    if (this.now[id] === key) return;
    this.now[id] = key;
    const b = $(id);
    b.hidden = hidden;
    b.firstElementChild.innerHTML = ICONS[icon];
    b.lastElementChild.textContent = label;
    b.classList.toggle('off', off);
    b.classList.toggle('want', want);
    this.boxes = null;
  }

  ready(share) { const v = `${Math.round(share * 100)}%`; if (v !== this.now.ready) { this.now.ready = v; $('second').style.setProperty('--ready', v); } }

  /** How far we have pulled ourselves free: the big button fills up. */
  free(share) { const v = `${Math.round(clamp(share) * 100)}%`; if (v !== this.now.free) { this.now.free = v; $('main').style.setProperty('--ready', v); } }

  /** How far a searching hunter has made us out. */
  eye(share) { const v = `${Math.round(clamp(share) * 20) * 5}%`; if (v !== this.now.eye) { this.now.eye = v; $('eye').style.setProperty('--eye', v); } }

  ring(id, share) { const v = `${(clamp(share) * 100).toFixed(1)} 100`; if (this.now[id] !== v) { this.now[id] = v; $(id).style.strokeDasharray = v; } }

  state(p) {
    this.ring('food', p.food);
    this.ring('rest', p.breath ?? p.rest); // a dolphin watches its breath instead
    const low = p.food < 0.2;
    if (this.now.low !== low) { this.now.low = low; $('dial').classList.toggle('low', low); }
    $('dial').ariaLabel = `Food ${Math.round(p.food * 10) * 10} percent`;
    if (this.now.hearts !== p.hearts) { this.now.hearts = p.hearts; $('hearts').innerHTML = [1, 2, 3].map((i) => `<svg viewBox="0 0 24 24" class="${p.hearts >= i ? '' : 'gone'}" aria-hidden="true">${HEART}</svg>`).join(''); $('hearts').ariaLabel = `${p.hearts} of 3 lives`; }
    const [cls, text] = p.seen < 0.24 ? ['hid', 'Hidden'] : p.seen < 0.55 ? ['', 'Quiet'] : ['out', 'In plain sight']; // eslint-disable-line no-nested-ternary
    if (this.now.seen !== text) { this.now.seen = text; $('seen').className = `seen ${cls}`; this.put('seenText', text); }
  }

  goal(g) {
    $('goal').classList.remove('done');
    this.put('goalText', g?.text ?? '');
    this.count(g);
  }

  count(g) {
    if (!g) return;
    this.ring('goalRing', g.have / g.need);
    this.put('goalCount', g.kind === 'eat' ? `${g.have} of ${g.need}` : '');
  }

  done() { const e = $('goal'); e.classList.remove('done'); e.getBoundingClientRect(); e.classList.add('done'); }

  clock(hour, sky, share, night) {
    const m = Math.floor(((hour % 1) * 60) / 5) * 5;
    const h = Math.floor(hour);
    this.put('time', `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`);
    this.put('sky', sky);
    const a = Math.PI * (1 - clamp(share));
    const at = `${(50 + 42 * Math.cos(a)).toFixed(1)},${(34 - 30 * Math.sin(a)).toFixed(1)}`;
    if (at !== this.now.orb) { this.now.orb = at; const [x, y] = at.split(','); $('orb').setAttribute('cx', x); $('orb').setAttribute('cy', y); }
    if (night !== this.now.night) { this.now.night = night; $('clock').classList.toggle('night', night); }
  }

  /** The thermometer under the clock, and how the body takes it: climate.js. */
  air(warm, moist, sign) {
    this.put('air', warm);
    this.put('moist', moist);
    this.put('feelText', sign?.text ?? '');
    $('feel').hidden = !sign;
    if (sign) $('feel').className = `seen feel ${sign.kind} ${sign.level > 1 ? 'much' : ''}`;
  }

  /** Buttons and words that lie over the picture, the lowest first. */
  covers() { return ['main', 'second', 'extra', 'hint', 'find'].map($).filter((e) => !e.hidden && (e.type === 'button' || e.classList.contains('show'))).map((e) => e.getBoundingClientRect()).sort((a, b) => b.bottom - a.bottom); }

  /** A pin over a place in the world, kept inside the edges of the screen and above whatever would hide it. */
  mark(id, spot, label) {
    const e = $(id);
    const on = Boolean(spot);
    if (e.hidden === on) e.hidden = !on;
    if (!on) return;
    this.boxes ??= this.covers();
    const [r, low] = [20 * this.zoom, (label ? 40 : 20) * this.zoom];
    let { y } = spot;
    this.boxes.forEach((b) => { if (spot.x + r > b.left && spot.x - r < b.right && y + low > b.top && y - r < b.bottom) y = b.top - low; });
    e.style.transform = `translate(${spot.x / this.zoom}px, ${y / this.zoom}px)`;
    if (label !== undefined) { const b = e.lastElementChild; if (b.textContent !== label) b.textContent = label; }
  }

  find(id, line) {
    if (this.faces.last !== id) { this.faces.last = id; $('findFace').src = face(id); }
    $('findName').textContent = this.guide[id].name;
    $('findLine').textContent = line;
    $('find').classList.add('show');
    this.boxes = null;
    clearTimeout(this.findOff);
    this.findOff = setTimeout(() => { $('find').classList.remove('show'); this.boxes = null; }, 3200);
  }

  cheer(text) {
    const c = $('cheer');
    c.classList.remove('show');
    c.textContent = text;
    c.getBoundingClientRect(); // starts the animation again
    c.classList.add('show');
  }

  hint(text, { bad = false, long = 5200 } = {}) {
    const h = $('hint');
    clearTimeout(this.hintOff);
    if (text) { h.textContent = text; h.classList.toggle('bad', bad); this.hintOff = setTimeout(() => { h.classList.remove('show'); this.boxes = null; }, long); }
    h.classList.toggle('show', Boolean(text));
    this.boxes = null;
  }

  /** The choice how hard the hunters try, on the choice of the animal and on the pause card. */
  nerve(level) { document.querySelectorAll('.nerve').forEach((b) => { b.textContent = `Hunters: ${level}`; }); }

  sound(on) { $('sound').textContent = on ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', String(on)); }

  music(on) { $('music').textContent = on ? 'Music on' : 'Music off'; $('music').setAttribute('aria-pressed', String(on)); }

  // ---- cards ----
  fact(prefix, [title, text, id]) {
    $(prefix[0]).textContent = title;
    $(prefix[1]).textContent = text;
    const a = id ? this.guide[id] : null;
    $(prefix[2]).replaceChildren(...(a ? ['Source: ', link(a.source, a.sourceName)] : []));
  }

  /** The report of a day. It always has the same order, so that a class can lay several side by side. */
  day({ title, line, fed, diary, others, meals, fact, crumbs: [n, words] = [0, 'Nothing today.'] }) { // crumbs: food without a picture
    const { guide } = this;
    this.diary = diary;
    $('dayTitle').textContent = title;
    $('dayLine').textContent = line;
    const total = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);
    const sum = (n, word) => make('div', {}, make('dt', { textContent: word }), make('dd', { textContent: n }));
    $('daySums').replaceChildren(sum(total(diary.ate) + n, 'Meals'), sum(total(diary.hunted), 'Times hunted'), sum(total(diary.people), 'Signs of people'), sum(diary.hearts, 'Lives left'));
    const faces = (counts, none) => { const list = Object.entries(counts); return list.length ? list.map(([id, n]) => make('li', {}, picture(id, 46), `${guide[id].name}${times(n)}`)) : [make('li', { textContent: none })]; };
    $('dayFed').textContent = fed;
    $('dayAte').replaceChildren(...faces(diary.ate, words));
    $('dayHunted').replaceChildren(...faces(diary.hunted, 'Nobody today.'));
    $('dayPeople').textContent = Object.entries(diary.people).map(([id, n], i) => `${i ? inText(SIGNS[id]) : SIGNS[id]}${times(n)}`).join(', ') || 'You met no signs of people today.';
    $('dayOthers').textContent = others;
    const top = Object.entries(meals).sort((a, b) => b[1] - a[1]).slice(0, 6);
    $('dayWeb').replaceChildren(...top.map(([k, n]) => { const [a, b] = k.split('>'); return make('li', {}, picture(a, 34), make('span', { textContent: `${guide[a].name} ate ${inText(guide[b].name)}${times(n)}` }), picture(b, 34)); }));
    this.fact(['factTitle', 'factText', 'factSource'], fact);
    this.open('day');
  }

  lost({ title, line, diary, fact }) {
    this.diary = diary;
    $('lostTitle').textContent = title;
    $('lostLine').textContent = line;
    this.fact(['lostFact', 'lostText', 'lostSource'], fact);
    this.open('lost');
  }
}
