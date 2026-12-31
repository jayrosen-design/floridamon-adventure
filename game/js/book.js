// The field guide: the food web of a place as something to explore. One animal at a time shows who eats it and what it eats.
import { $, link, make, picture } from './dom.js';
import { PLACES } from './places.js';
import foodWeb, { STEPS } from './web.js';

const FAR = 24; // the shortest way an arrow bends out of a row
const SUN = '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="9"/><path d="M24 4v7M24 37v7M4 24h7M37 24h7M10 10l5 5M33 33l5 5M38 10l-5 5M15 33l-5 5"/></svg>';

export default class Book {
  /** met and ate: ids of the animals that the player has seen and eaten. */
  constructor(guide, met, ate) {
    Object.assign(this, { guide, met, ate });
    this.dialog = $('guide');
    this.web = $('web');
    this.narrow = window.matchMedia('(max-width: 760px) and (max-aspect-ratio: 1/1)');
    $('guidePlace').replaceChildren(...Object.values(PLACES).map((p) => make('option', { value: p.id, textContent: p.name })));
    $('guidePlace').addEventListener('change', () => this.show($('guidePlace').value));
    this.web.addEventListener('keydown', (e) => this.key(e));
    new ResizeObserver(() => this.arrows()).observe(this.web);
    this.dialog.addEventListener('close', () => this.hush());
  }

  /** Opens the web of a place, at one animal if it is named. */
  show(place, id) {
    const { guide, met, ate, web } = this;
    this.place = PLACES[place];
    this.dialog.classList.remove('reads');
    this.net = foodWeb(this.place, guide);
    const { animals, plants, heard, step } = this.net;
    const moving = animals.filter((a) => this.place.fauna[a] || this.place.animals.includes(a)); // not the corals: they are animals too, but nobody runs into them
    $('guidePlace').value = place;
    $('guideLine').textContent = `${moving.filter((a) => met.has(a)).length} of ${moving.length} animals met, ${[...animals, ...plants].filter((a) => ate.has(a)).length} eaten`;
    const by = (a, b) => guide[a].group.localeCompare(guide[b].group) || guide[a].name.localeCompare(guide[b].name);
    const node = (a) => {
      const meets = moving.includes(a) || heard.includes(a);
      const marks = [ate.has(a) && 'eaten', meets && (met.has(a) ? 'met' : 'not met yet')].filter(Boolean);
      const b = make('button', { type: 'button', className: `node ${meets ? (met.has(a) && 'met') || 'new' : ''} ${ate.has(a) ? 'had' : ''}`, role: 'option', ariaSelected: 'false', tabIndex: -1 }, make('span', { className: 'ring' }, picture(a, 64, { loading: 'lazy' })), make('b', { textContent: guide[a].name }), make('span', { className: 'hide', textContent: marks.map((m) => `, ${m}`).join('') }));
      b.dataset.id = a;
      b.addEventListener('click', () => this.pick(a, true));
      return b;
    };
    const band = ([name, what], ids) => { const g = make('div', { className: 'band', role: 'group', ariaLabel: `${name}. ${what}` }, make('p', { ariaHidden: 'true' }, make('b', { textContent: name }), ` ${what}`), make('div', { className: 'kin' }, ...ids.sort(by).map(node))); return g; };
    this.lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.lines.setAttribute('aria-hidden', 'true');
    this.lines.setAttribute('class', 'lines');
    const bands = STEPS.map((s, i) => [s, [...animals, ...plants].filter((a) => step[a] === i)]).filter(([, ids]) => ids.length).reverse().map(([s, ids]) => band(s, ids));
    web.replaceChildren(this.lines, ...bands, make('p', { className: 'sun', role: 'presentation', innerHTML: `${SUN}<span><b>The sun</b> Its light feeds the plants, and the plants feed everyone above.</span>` }), ...(heard.length ? [band(['Only heard here', 'Listen for them while you play.'], heard)] : []));
    $('net').scrollTop = 0;
    this.pick(id && step[id] !== undefined ? id : bands[0].querySelector('.node').dataset.id);
  }

  /** Turns the web round one animal. read: also open its page where there is no room for both. */
  pick(id, read) {
    const { net, web } = this;
    this.id = id;
    const [up, down] = [net.eaten[id] ?? [], net.eats[id] ?? []];
    web.querySelectorAll('.node').forEach((b) => {
      const a = b.dataset.id;
      const me = a === id;
      b.ariaSelected = String(me);
      b.tabIndex = me ? 0 : -1;
      b.classList.toggle('up', up.includes(a));
      b.classList.toggle('down', down.includes(a));
      b.classList.toggle('far', !me && !up.includes(a) && !down.includes(a));
      if (me) this.at = b;
    });
    this.arrows();
    this.entry(id);
    if (read && this.narrow.matches && !this.dialog.classList.contains('reads')) { this.reads(true); this.onRead(); }
  }

  /** On a phone the web and the page of an animal take turns. */
  reads(on) {
    this.dialog.classList.toggle('reads', on);
    this.hush();
    if (on) $('entryName').focus(); else { this.at.focus({ preventScroll: true }); this.at.scrollIntoView({ block: 'center' }); }
  }

  /** Arrow keys go to the nearest animal in that direction, as it stands on the page. */
  key(e) {
    const way = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (!way || e.ctrlKey || e.metaKey || e.altKey || !e.target.matches('.node')) return;
    const from = e.target.getBoundingClientRect();
    const mid = (r) => [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
    const [x, y] = mid(from);
    let best = null;
    let least = 1e9;
    this.web.querySelectorAll('.node').forEach((b) => {
      const [bx, by] = mid(b.getBoundingClientRect());
      const [ahead, aside] = way[0] ? [(bx - x) * way[0], Math.abs(by - y)] : [(by - y) * way[1], Math.abs(bx - x)];
      if (ahead < 8 || (way[0] && aside > 8)) return;
      const far = ahead + aside * 2;
      if (far < least) { least = far; best = b; }
    });
    if (!best) return; // at the edge the page may scroll
    e.preventDefault();
    this.pick(best.dataset.id);
    best.focus({ preventScroll: true });
    best.scrollIntoView({ block: 'nearest' });
  }

  /** Arrows run the way the food goes: from the one that is eaten to the one that eats. */
  arrows() {
    const { web, lines, net, id, at } = this;
    if (!at?.isConnected || !web.offsetWidth) return;
    const box = web.getBoundingClientRect();
    const k = web.offsetWidth / box.width; // the page may be shown larger
    const place = (a) => { const r = web.querySelector(`[data-id="${a}"]`).getBoundingClientRect(); return { x: ((r.left + r.right) / 2 - box.left) * k, top: (r.top - box.top) * k, low: (r.bottom - box.top) * k }; };
    const path = (a, b, c) => { // from food a to eater b
      const [p, q] = [place(a), place(b)];
      const rises = p.top > q.low + 10;
      const [y1, y2] = [p.top, rises ? q.low + 4 : q.top - 6];
      const bend = Math.max(FAR, Math.abs(y1 - y2) * 0.45);
      return `<path class="${c}" marker-end="url(#tip-${c})" d="M${p.x.toFixed(1)} ${y1.toFixed(1)}C${p.x.toFixed(1)} ${(y1 - bend).toFixed(1)} ${q.x.toFixed(1)} ${(rises ? y2 + bend : y2 - bend).toFixed(1)} ${q.x.toFixed(1)} ${y2.toFixed(1)}"/>`;
    };
    const tip = (c) => `<marker id="tip-${c}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto"><path class="${c}" d="M0 0L10 5L0 10z"/></marker>`;
    lines.setAttribute('viewBox', `0 0 ${web.offsetWidth} ${web.offsetHeight}`);
    lines.innerHTML = `<defs>${tip('up')}${tip('down')}</defs>${(net.eats[id] ?? []).map((a) => path(a, id, 'down')).join('')}${(net.eaten[id] ?? []).map((a) => path(id, a, 'up')).join('')}`;
  }

  /** The page of one animal or plant. */
  entry(id) {
    const { guide, net, place } = this;
    const a = guide[id];
    const plant = !a.eats;
    this.hush();
    const kin = (list, cls, more) => make('ul', { className: `kin ${cls}` }, ...list.map((b) => { const button = make('button', { type: 'button', className: 'node' }, make('span', { className: 'ring' }, picture(b, 56)), make('b', { textContent: guide[b].name }), ...(more(b) ? [make('small', { textContent: more(b) })] : [])); button.addEventListener('click', () => { this.pick(b); $('entryName').focus(); $('entry').scrollTop = 0; }); return make('li', {}, button); }));
    const only = (h, p) => (net.young.has(`${h}>${p}`) ? 'only young ones' : '');
    const row = (t, d) => (d ? [make('div', {}, make('dt', { textContent: t }), make('dd', { textContent: d }))] : []);
    const [up, down] = [net.eaten[id] ?? [], net.eats[id] ?? []];
    const loud = a.sound && make('p', { className: 'voice' }, make('button', { type: 'button', className: 'plain', textContent: 'Hear it' }), make('span', { textContent: `${a.sound.what}.${a.sound.by ? ` ${a.sound.by}, ${a.sound.license}` : ''}` }));
    loud?.firstChild.addEventListener('click', () => this.sing(id, loud.firstChild));
    const heard = net.step[id] === undefined;
    const hosts = Object.entries(a.hosts ?? {}).filter(([b]) => net.animals.includes(b));
    $('entry').replaceChildren(
      make('div', { className: 'who' }, picture(id, 240, { alt: a.name }), make('div', {}, make('h2', { id: 'entryName', tabIndex: -1, textContent: a.name }), make('p', { className: 'sci', textContent: a.sci }))),
      ...(loud ? [loud] : []),
      ...(heard ? [] : [make('h3', { className: 'up', textContent: 'Who eats me?' }), up.length ? kin(up, 'up', (b) => (plant ? a.feeds?.[b] : only(b, id))) : make('p', { textContent: plant ? 'Nobody in this web, though many small creatures may.' : 'Nobody here, once I am grown.' })]),
      make('h3', { className: 'down', textContent: plant ? 'What do I live on?' : 'Whom do I eat?' }),
      make('p', { textContent: plant ? 'Sunlight, air and water.' : `${a.eats}.` }),
      ...(down.length ? [kin(down, 'down', (b) => only(id, b) || guide[b].feeds?.[id])] : []),
      ...(hosts.length ? [make('h3', { textContent: 'Who else needs me?' }), make('ul', { className: 'plainly' }, ...hosts.map(([b, how]) => make('li', {}, make('b', { textContent: guide[b].name }), `: ${how}`)))] : []),
      make('h3', { textContent: 'Good to know' }),
      make('p', { textContent: a.about }),
      make('dl', {}, ...row('Size', a.size), ...row('In the game', place.fauna[id] && `About ${place.fauna[id] + (place.crowd ?? []).reduce((n, c) => n + (c.id === id ? c.n : 0), 0)} near you here`), ...row('Status', a.status), ...row('Threat', a.risk), ...row('You can help', a.help)),
      ...(a.source ? [make('p', { className: 'source' }, 'Source: ', link(a.source, a.sourceName))] : []),
    );
    $('entry').scrollTop = 0;
  }

  /** The voice of an animal, even while the sound of the game is off: somebody asked for it. */
  sing(id, button) {
    const again = this.voice?.button === button;
    this.hush();
    if (again) return;
    const tune = new Audio(`data/sounds/${id}.mp3`);
    this.voice = { tune, button };
    button.textContent = 'Stop'; // eslint-disable-line no-param-reassign
    tune.addEventListener('ended', () => this.hush());
    tune.play().catch(() => this.hush());
  }

  hush() { if (!this.voice) return; this.voice.tune.pause(); this.voice.button.textContent = 'Hear it'; this.voice = null; }
}
