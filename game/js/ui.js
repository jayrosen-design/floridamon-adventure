// Everything on the page around the 3D view.
import { HEROES } from './heroes.js';
import { PLACES } from './places.js';
import { clamp, inText } from './util.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const face = (id) => `data/pictures/${id}.webp`;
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
  sleep: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
};

Object.values(HEROES).forEach((h) => Object.assign(ICONS, h.icons));

const times = (n) => (n > 1 ? ` × ${n}` : '');

export default class Ui {
  constructor(guide) { this.guide = guide; this.text = {}; this.faces = {}; }

  view(name) {
    document.body.dataset.view = name;
    $('hud').inert = name !== 'play';
    ['title', 'map', 'select'].forEach((s) => { $(s).inert = s !== name; });
    if (name === 'play') document.activeElement?.blur();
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
  async map(act) {
    const { line, places } = await (await fetch('data/map.json')).json();
    $('florida').innerHTML = `<path d="${line}"/>`;
    const light = (id, on) => document.querySelectorAll(`[data-place=${id}]`).forEach((e) => e.classList.toggle('on', on));
    Object.values(PLACES).forEach((p) => {
      const [x, y] = places[p.id];
      const pin = make('button', { type: 'button', className: 'pin' }, make('i'), make('span', { textContent: p.name }));
      pin.style.left = `${x / 10}%`;
      pin.style.top = `${y / 9.57}%`;
      const [lat, lon] = p.at;
      const card = make('button', { type: 'button', className: 'place' }, make('img', { src: `data/pictures/place_${p.id}_small.webp`, alt: '', loading: 'lazy' }), make('span', {}, make('b', { textContent: p.name }), make('em', { textContent: p.line }), make('small', { textContent: `${p.site}. ${lat.toFixed(3)}° N, ${(-lon).toFixed(3)}° W` })));
      [pin, card].forEach((e) => { e.dataset.place = p.id; e.addEventListener('click', () => act(p.id)); e.addEventListener('pointerenter', () => light(p.id, true)); e.addEventListener('pointerleave', () => light(p.id, false)); });
      $('pins').append(pin);
      $('places').append(make('li', {}, card));
      $('sites').append(make('li', { textContent: `${p.name}: ${p.site}, ${lat.toFixed(3)}° N, ${(-lon).toFixed(3)}° W` }));
    });
  }

  choose(ids, act) {
    $('animals').replaceChildren(...ids.map((id) => { const b = make('button', { type: 'button', className: 'animal', ariaLabel: this.guide[id].name }, make('img', { src: face(id), alt: '' })); b.dataset.id = id; b.addEventListener('click', () => act(id)); return b; }));
  }

  chosen(id, place, fears) {
    const a = this.guide[id];
    document.querySelectorAll('.animal').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
    $('selectPlace').textContent = place.name;
    $('selectName').textContent = a.name;
    $('selectSci').textContent = a.sci;
    $('selectSize').textContent = a.size;
    $('selectEats').textContent = a.eats;
    $('selectFears').textContent = fears;
  }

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
  }

  ready(share) { const v = `${Math.round(share * 100)}%`; if (v !== this.now.ready) { this.now.ready = v; $('second').style.setProperty('--ready', v); } }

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

  /** A pin over a place in the world, kept inside the edges of the screen. */
  mark(id, spot, label) {
    const e = $(id);
    const on = Boolean(spot);
    if (e.hidden === on) e.hidden = !on;
    if (!on) return;
    e.style.transform = `translate(${spot.x}px, ${spot.y}px)`;
    if (label !== undefined) { const b = e.lastElementChild; if (b.textContent !== label) b.textContent = label; }
  }

  find(id, line) {
    if (this.faces.last !== id) { this.faces.last = id; $('findFace').src = face(id); }
    $('findName').textContent = this.guide[id].name;
    $('findLine').textContent = line;
    $('find').classList.add('show');
    clearTimeout(this.findOff);
    this.findOff = setTimeout(() => $('find').classList.remove('show'), 3200);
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
    if (text) { h.textContent = text; h.classList.toggle('bad', bad); this.hintOff = setTimeout(() => h.classList.remove('show'), long); }
    h.classList.toggle('show', Boolean(text));
  }

  sound(on) { $('sound').textContent = on ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', String(on)); }

  // ---- cards ----
  fact(prefix, [title, text, id]) {
    $(prefix[0]).textContent = title;
    $(prefix[1]).textContent = text;
    const a = id ? this.guide[id] : null;
    $(prefix[2]).replaceChildren(...(a ? ['Source: ', make('a', { href: a.source, target: '_blank', rel: 'noopener', textContent: a.sourceName })] : []));
  }

  day({ title, line, fed, eaten, meals, fact }) {
    $('dayFed').textContent = fed;
    $('dayTitle').textContent = title;
    $('dayLine').textContent = line;
    const ate = Object.entries(eaten);
    $('dayAte').replaceChildren(...(ate.length ? ate.map(([id, n]) => make('span', {}, make('img', { src: face(id), alt: '' }), `${this.guide[id].name}${times(n)}`)) : ['Nothing today.']));
    const top = Object.entries(meals).sort((a, b) => b[1] - a[1]).slice(0, 6);
    $('dayWeb').replaceChildren(...(top.length ? top.map(([k, n]) => { const [a, b] = k.split('>'); return make('li', {}, make('img', { src: face(a), alt: '' }), make('span', { textContent: `${this.guide[a].name} ate ${inText(this.guide[b].name)}${times(n)}` }), make('img', { src: face(b), alt: '' })); }) : [make('li', { textContent: 'A quiet day: nobody near you was eaten.' })]));
    this.fact(['factTitle', 'factText', 'factSource'], fact);
    this.open('day');
  }

  lost({ title, line, fact }) {
    $('lostTitle').textContent = title;
    $('lostLine').textContent = line;
    this.fact(['lostFact', 'lostText', 'lostSource'], fact);
    this.open('lost');
  }

  book(ids, met, first) {
    const list = ids.filter((id) => this.guide[id]).sort((a, b) => this.guide[a].name.localeCompare(this.guide[b].name));
    $('guideLine').textContent = `${list.filter((id) => met.has(id)).length} of ${list.length} met`;
    const show = (id) => {
      const a = this.guide[id];
      $('shelf').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
      const row = (t, d) => make('div', {}, make('dt', { textContent: t }), make('dd', { textContent: d }));
      $('entry').replaceChildren(make('img', { src: face(id), alt: a.name }), make('h2', { textContent: a.name }), make('p', { className: 'sci', textContent: a.sci }), make('p', { textContent: a.about }), make('dl', {}, row('Size', a.size), ...(a.eats ? [row('Eats', a.eats)] : []), row('Status', a.status), row('Threat', a.risk), row('You can help', a.help)), make('p', { className: 'source' }, 'Source: ', make('a', { href: a.source, target: '_blank', rel: 'noopener', textContent: a.sourceName })));
      $('entry').scrollTop = 0;
    };
    $('shelf').replaceChildren(...list.map((id) => { const b = make('button', { type: 'button', className: met.has(id) ? '' : 'new' }, make('img', { src: face(id), alt: '', loading: 'lazy' }), this.guide[id].name); b.dataset.id = id; b.addEventListener('click', () => show(id)); return b; }));
    show(first && this.guide[first] ? first : list[0]);
    this.open('guide');
  }

  credits() {
    $('credits').replaceChildren(...Object.values(this.guide).filter((a) => a.sound).map((a) => make('li', {}, [`${a.name}: ${a.sound.what}.`, a.sound.by && `${a.sound.by}, ${a.sound.license}`].filter(Boolean).join(' '))));
  }
}
