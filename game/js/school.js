// For classrooms: three tasks for every place, made from its food web, and the days lived on this device side by side.
import { $, copies, link, make } from './dom.js';
import { HEROES } from './heroes.js';
import { PLACES } from './places.js';
import foodWeb from './web.js';
import { inText } from './util.js';

/** Signs of people that a day report counts. */
export const SIGNS = {
  line: 'Old fishing line', bag: 'Plastic bag', bottle: 'Plastic bottle', can: 'Drink can', oil: 'Spilled oil', boat: 'Motor boat close by', ram: 'Hit by a motor boat', people: 'Shots by poachers', near: 'Poachers too close', launch: 'Rocket launch',
  balloon: 'Balloon', fire: 'Planned fire', fireHit: 'Burned by a planned fire', road: 'Road with cars', roadHit: 'Hit by a car', skiff: 'Fishing boat or trap', glassboat: 'Glass-bottom boat', divers: 'Snorkelers', helper: 'People who help wild animals', bats: 'Houses for bats', lighthouse: 'Lighthouse',
};
const TABS = [['tabSchool', 'school'], ['tabReal', 'real'], ['tabCredits', 'credits']];
const total = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);
const several = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0]);
const oclock = (h) => { const n = Math.round(h) % 24; return `${((n + 11) % 12) + 1} ${n < 12 ? 'am' : 'pm'}`; };

/** Three tasks that can be answered by playing at a place: title, task, and what to look for. */
export function tasks(place, guide) {
  const web = foodWeb(place, guide);
  const { eats, high, hunters } = web;
  const name = (id) => inText(guide[id].name);
  const names = (ids) => several(ids.map(name));
  const by = (list, score) => [...list].sort((a, b) => score(b) - score(a));
  const many = (id) => Object.values(PLACES).filter((p) => p.animals.includes(id)).length;
  const [first] = by(place.animals, (id) => hunters(id).length - many(id) * 100 - (hunters(id).length ? 0 : 1e4)); // the animal that makes this place special, but one that is hunted
  const wary = by(place.animals, (id) => hunters(id).length);
  const [prey, calm] = [wary[0], wary[wary.length - 1]];
  const other = place.animals.find((id) => ![first, prey, calm].includes(id)) ?? first;

  // one chain through the first animal: down to a plant, and up until nobody hunts
  const chain = [first];
  while (eats[chain[0]].some((p) => !chain.includes(p) && high[p] < high[chain[0]])) chain.unshift(by(eats[chain[0]].filter((p) => high[p] < high[chain[0]]), (p) => -high[p])[0]);
  if (high[chain[0]] > 0) chain.unshift(null);
  for (let up = hunters(first); up.length; up = hunters(chain[chain.length - 1]).filter((h) => !chain.includes(h))) chain.push(by(up, (h) => high[h])[0]);

  const awake = (id) => { const n = hunters(id).length; return `The ${name(id)} starts at about ${oclock(HEROES[id].begin)} and sleeps from about ${oclock(HEROES[id].bed[0])}. ${n ? `${n} kind${n > 1 ? 's' : ''} of animal${n > 1 ? 's' : ''} hunt${n > 1 ? '' : 's'}` : 'Nobody here hunts'} it.`; };
  const both = eats[prey].filter((p) => eats[calm].includes(p));
  return [
    ['Who eats whom?', `Live a day as the ${name(first)}. Write down what you eat and who hunts you. Then draw a food chain with you in it, from the sun up to the top.`,
      `Food here: ${eats[first].length ? names(eats[first]) : guide[first].eats.toLowerCase()}. Hunters here: ${hunters(first).length ? names(hunters(first)) : 'none'}. One chain: ${['sun', ...chain.map((id) => (id ? name(id) : 'plants'))].join(' → ')}.`],
    prey === calm
      ? ['Slow or fast?', `Live the same day twice as the ${name(prey)}. Creep and hide on the first day, hurry on the second. Compare your day reports. When were you hunted more often?`, awake(prey)]
      : ['One place, two lives', `Half of the class lives a day as the ${name(prey)}, the other half as the ${name(calm)}. Compare your day reports. Who was awake when? Who ate what? Who was hunted more often, and why?`,
        `${awake(prey)} ${awake(calm)} ${both.length ? `Both eat: ${names(both)}.` : 'They share no food here.'}`],
    ['People and wild animals', `Live two days as the ${name(other)}. Look for signs of people, and read the card at the end of each day. What harms the ${name(other)}, what helps it, and what did people change at this place?`,
      `Harm: ${guide[other].risk} Help: ${guide[other].help} The place: ${place.lesson[1]}`],
  ];
}

const ended = (d) => (d.end ? { eaten: 'Caught', hunger: 'Starved', air: 'Out of air', boat: 'Hit by a boat', people: 'Shot', fire: 'Burned', road: 'Hit by a car' }[d.end] ?? 'Died' : 'Lived');
const HEAD = ['Animal', 'Place', 'Day', 'Meals', 'Times hunted', 'Signs of people', 'Lives left', 'End'];
const row = (d, guide) => [guide[d.animal].name, PLACES[d.place].name, d.day, total(d.ate), total(d.hunted), total(d.people), d.hearts, ended(d)];
const listed = (counts, name) => Object.entries(counts).map(([id, n]) => `${name(id)} × ${n}`).join(', ') || 'none';

/** The report of one day as plain text, always in the same order. */
export const dayText = (d, guide) => [
  'Floridamon Adventures: day report',
  ...HEAD.map((h, i) => `${h}: ${row(d, guide)[i]}`),
  `Eaten: ${listed(d.ate, (id) => guide[id].name)}`,
  `Hunted by: ${listed(d.hunted, (id) => guide[id].name)}`,
  `People: ${listed(d.people, (id) => SIGNS[id])}`,
].join('\n');

export default class School {
  /** days: the diaries kept on this device. */
  constructor(guide, days) {
    Object.assign(this, { guide, days });
    const list = Object.values(PLACES);
    $('taskPlace').replaceChildren(...list.map((p) => make('option', { value: p.id, textContent: p.name })));
    $('taskPlace').addEventListener('change', () => this.show($('taskPlace').value));
    $('sites').replaceChildren(...list.map((p) => make('li', {}, make('b', { textContent: p.name }), `: ${p.site}, ${p.at[0].toFixed(3)}° N, ${(-p.at[1]).toFixed(3)}° W. ${p.notes ?? ''}`)));
    $('changed').append(...[...new Set(Object.values(HEROES).map((h) => h.changed).filter(Boolean))].map((textContent) => make('li', { textContent })));
    $('voices').replaceChildren(...Object.values(guide).filter((a) => a.sound).flatMap((a) => [a.sound, ...(a.sound.more ?? [])].map((s) => make('li', {}, `${a.name}: ${s.what}.`, ...(s.by ? [' ', link(s.source, s.by), `, ${s.license}`] : [])))));
    $('print').addEventListener('click', () => window.print());
    $('clearDays').addEventListener('click', () => { days.length = 0; this.onClear(); this.table(); $('daysTitle').focus(); });
    TABS.forEach(([tab, page], i) => {
      $(tab).addEventListener('click', () => this.tab(page));
      $(tab).addEventListener('keydown', (e) => {
        const to = { ArrowLeft: i + 2, ArrowRight: i + 1, Home: 0, End: 2 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        const [next, its] = TABS[to % 3];
        this.tab(its);
        $(next).focus();
      });
    });
    copies($('copyDays'), () => [HEAD, ...days.map((d) => row(d, guide))].map((r) => r.join('\t')).join('\n'));
  }

  /** Turns to one of the pages in the About card. */
  tab(name) { TABS.forEach(([tab, page]) => { const on = page === name; $(page).hidden = !on; $(tab).ariaSelected = String(on); $(tab).tabIndex = on ? 0 : -1; if (on) $('about').setAttribute('aria-labelledby', tab); }); }

  show(id) {
    $('taskPlace').value = id;
    $('taskWhere').textContent = PLACES[id].name;
    $('tasks').replaceChildren(...tasks(PLACES[id], this.guide).map(([title, task, look]) => make('li', {}, make('h3', { textContent: title }), make('p', { textContent: task }), make('details', {}, make('summary', { textContent: 'What to look for' }), make('p', { textContent: look })))));
    this.table();
  }

  /** The days on this device, the newest first. */
  table() {
    const { days, guide } = this;
    $('noDays').hidden = days.length > 0;
    $('someDays').hidden = !days.length;
    $('daysHead').replaceChildren(...HEAD.map((t) => make('th', { scope: 'col', textContent: t })));
    $('daysBody').replaceChildren(...[...days].reverse().map((d) => { const [animal, ...rest] = row(d, guide); return make('tr', {}, make('th', { scope: 'row', textContent: animal }), ...rest.map((t) => make('td', { textContent: t }))); }));
  }
}
