// What free roam shows on the page: the column of tools, the card of the animal the visitor follows, the sky and the notes.
import { $, face, make, picture, times } from './dom.js';
import Garden from './garden.js';
import Phone from './phone.js';
import PhotoPanel from './photo_panel.js';
import { clamp, inText } from './util.js';

const clock = (hour) => { const h = Math.floor(hour) % 24; return `${((h + 11) % 12) + 1}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };

/** Arrow keys inside a toolbar, for browsers that do not know focusgroup yet. */
function rove(bar) {
  if ('focusGroup' in HTMLElement.prototype) return;
  const all = [...bar.querySelectorAll('button')];
  const to = (b) => all.forEach((x) => { x.tabIndex = x === b ? 0 : -1; });
  to(all[0]);
  bar.addEventListener('focusin', (e) => to(e.target));
  bar.addEventListener('keydown', (e) => {
    const list = all.filter((b) => !b.hidden);
    const at = list.indexOf(e.target);
    const next = { ArrowDown: list[(at + 1) % list.length], ArrowUp: list.at(at - 1), Home: list[0], End: list.at(-1) }[e.key];
    if (next) { e.preventDefault(); next.focus(); }
  });
}

export default class RoamPanel {
  constructor(ui, act, game, store) {
    Object.assign(this, { ui, act, roam: null, now: {}, left: 0, garden: new Garden(game, store), photo: new PhotoPanel(ui, game, { album: act.album, place: act.place, begin: () => { this.begin(); this.phone.put(false); } }), phone: new Phone(ui, game, { input: act.input, begin: () => { this.begin(); this.photo.put(false); } }) });
    this.garden.onPick = () => { this.sheet(null); this.roam.choose(null); this.left = 0; };
    rove($('tools'));
    $('tools').addEventListener('click', (e) => { if (e.detail) e.target.closest('button')?.blur(); }); // after the mouse, the space bar belongs to the game again
    this.sheets = { toolAdd: 'thingSheet', toolSky: 'skySheet', toolNotes: 'noteSheet' };
    Object.entries(this.sheets).forEach(([b, s]) => ui.on(b, () => this.sheet($(s).hidden ? s : null)));
    ui.on('toolShow', () => { this.garden.hand = null; if (!this.roam.show()) ui.hint('Nothing to see here just now.'); });
    ui.on('petBe', () => this.be());
    ui.on('petOff', () => this.roam.choose(null));
    ui.on('petRead', () => act.read(this.roam.chosen.s.id));
    ui.on('petSafe', () => { const { chosen: c } = this.roam; this.roam.protect(c, !c.safe); ui.hint(c.safe ? 'Protected. Nothing can catch it now.' : 'No longer protected.', { long: 2600 }); });
    ui.on('letGo', act.release);
    $('skyHour').addEventListener('input', (e) => act.hour(Number(e.target.value)));
    $('skySheet').addEventListener('change', (e) => { const { name, value } = e.target; if (name === 'pace') this.roam.pace = value; else if (name === 'weather') this.roam.weather(value || null); else if (name === 'warmth') game.g.climate.force({ kind: value }); });
    $('skySheet').addEventListener('submit', (e) => e.preventDefault());
    $('hud').addEventListener('keydown', (e) => { if (e.key !== 'Escape' || !this.open) return; e.stopPropagation(); const b = Object.keys(this.sheets).find((k) => this.sheets[k] === this.open); this.sheet(null); $(b).focus(); });
  }

  /** The visitor's hands are free for the camera or the phone. */
  begin() { this.sheet(null); this.garden.hand = null; this.garden.show(null); this.roam.choose(null); }

  /** mode: 'watch' as a visitor, 'lead' an animal, 'live' as one, or null when free roam is over. */
  set(roam, mode) {
    this.roam = roam;
    if (mode) document.body.dataset.roam = mode; else delete document.body.dataset.roam;
    $('letGo').hidden = !roam || mode === 'watch';
    if (mode !== 'watch') { this.photo.put(false); this.phone.put(false); this.sheet(null); this.garden.hand = null; this.garden.show(null); }
    this.left = 0;
    this.now = {};
    this.ui.now = {};
    this.ui.boxes = null;
    ['mark', 'danger', 'eye'].forEach((m) => this.ui.mark(m, null));
    this.card();
  }

  sheet(id) {
    this.open = id;
    Object.entries(this.sheets).forEach(([b, s]) => { $(s).hidden = s !== id; $(b).setAttribute('aria-expanded', String(s === id)); });
    this.now.notes = null;
    if (id) { this.garden.hand = null; this.phone.put(false); }
    if (id === 'thingSheet') this.garden.list();
  }

  /** A tap or a click in the picture: puts down what is in the hand, or chooses an animal or a thing. */
  tap(x, y) {
    const { roam, garden } = this;
    if (roam.lead) return;
    if (this.photo.on) { this.photo.tap(x, y); return; }
    if (this.open) { this.sheet(null); return; }
    if (garden.hand) { const at = roam.ray(x, y); if (at) garden.put(at); return; }
    const one = roam.find(x, y);
    if (one) { garden.show(null); roam.choose(one); return; }
    const thing = garden.find(x, y);
    if (thing) { roam.choose(null); garden.show(thing); }
  }

  /** The round buttons, where they do more than fly. */
  press(input) {
    const { roam, garden } = this;
    roam.hands = Boolean(garden.hand) || this.photo.on; // the buttons put things down now, or work the camera
    if (roam.lead) return;
    if (this.photo.on) { this.photo.press(input); return; }
    if (garden.hand) { if (input.took('main')) garden.put(); if (input.took('second')) { garden.hand = null; this.left = 0; this.ui.hint(null); } } else if (input.took('extra') && roam.aim) roam.choose(roam.aim);
  }

  be() {
    const { roam } = this;
    const { chosen: c } = roam;
    const how = roam.be();
    if (how === 'lead') { this.set(roam, 'lead'); this.ui.hint(`You lead the ${inText(roam.name(c))}. It keeps its own hunger and speed.`, { long: 5000 }); }
  }

  /** The card of the animal that is followed. */
  card() {
    const { roam, ui } = this;
    const c = roam?.chosen;
    const e = $('pet');
    e.hidden = !c;
    if (!c) return;
    if (this.now.pet !== c) {
      this.now.pet = c;
      $('petFace').src = face(c.s.id);
      $('petName').textContent = roam.name(c);
      const how = roam.can(c);
      $('petBe').hidden = !how;
      $('petBe').textContent = how === 'full' ? 'Live as it' : 'Lead it';
    }
    ui.put('petDoes', roam.does(c));
    const food = Math.round(clamp(c.food) * 20) * 5;
    if (this.now.food !== food) { this.now.food = food; $('petFood').value = food; $('petFed').textContent = food > 70 ? 'Well fed' : food > 35 ? 'Could eat' : 'Hungry'; } // eslint-disable-line no-nested-ternary
    const safe = Boolean(c.safe);
    if (this.now.safe !== safe) { this.now.safe = safe; $('petSafe').setAttribute('aria-pressed', String(safe)); }
  }

  notes() {
    const { roam, ui } = this;
    if (this.open !== 'noteSheet' || (this.now.notes && !roam.news)) return;
    this.now.notes = true;
    roam.news = false;
    const { stats } = roam.life;
    ui.put('noteSum', `Since you came, ${stats.eaten || 'no'} ${stats.eaten === 1 ? 'animal was' : 'animals were'} eaten${stats.pairs ? ` and ${stats.pairs} new pair${stats.pairs > 1 ? 's' : ''} formed` : ''}.`);
    $('noteList').replaceChildren(...(roam.notes.length ? roam.notes.map((n) => make('li', {}, n.id ? picture(n.id, 34) : '', make('span', {}, `${n.text}${times(n.n)}`, make('small', { textContent: clock(n.hour) })))) : [make('li', { textContent: 'Nothing yet. Watch for a while.' })]));
  }

  /** What the round buttons do now. */
  buttons() {
    const { roam, ui } = this;
    if (roam.lead) { const b = roam.lead.buttons(); ['main', 'second', 'extra'].forEach((k) => ui.button(k, ...b[k])); return; }
    if (this.photo.on) { this.photo.buttons(); return; }
    if (this.garden.hand) { ui.button('main', 'put', 'Put here', { off: this.garden.hand.why !== true }); ui.button('second', 'done', 'Done'); ui.button('extra', 'eye', '', { hidden: true }); return; }
    if (roam.chosen) { ui.button('main', 'near', 'Closer'); ui.button('second', 'wide', 'Back'); ui.button('extra', 'eye', '', { hidden: true }); return; }
    ui.button('main', 'rise', 'Up');
    ui.button('second', 'dive', 'Down');
    const c = roam.aim && (roam.aim.c ?? { s: roam.aim.band.s });
    ui.button('extra', 'eye', c ? `Follow: ${roam.name(c)}` : '', { hidden: !c });
  }

  /** The time slider follows the sun, unless somebody holds it. */
  time(hour) {
    const e = $('skyHour');
    const text = clock(hour);
    if (this.open !== 'skySheet' || this.now.time === text) return;
    this.now.time = text;
    if (document.activeElement !== e || Math.abs(Number(e.value) - hour) > 0.3) e.value = hour;
    e.setAttribute('aria-valuetext', text);
    $('skyTime').textContent = text;
  }

  update(dt, hour) {
    this.left -= dt;
    this.photo.update(dt);
    this.phone.update();
    this.time(hour);
    if (this.left > 0) return;
    this.left = 0.2;
    this.card();
    this.buttons();
    this.notes();
  }
}
