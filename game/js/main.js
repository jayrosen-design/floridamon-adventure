// Floridamon Adventures: starts the page, opens a place, and runs the game.
import * as THREE from 'three';
import Follow from './camera.js';
import Effects from './effects.js';
import Input from './input.js';
import Life from './life.js';
import { PUSHERS, U } from './light.js';
import People from './people.js';
import PLACES from './places.js';
import Player, { HEROES } from './player.js';
import Sound from './sound.js';
import SPECIES, { FAUNA } from './species.js';
import Story, { DAYS } from './story.js';
import Ui from './ui.js';
import { clamp, smooth } from './util.js';
import View, { QUALITY } from './view.js';
import Weather from './weather.js';

const $ = (id) => document.getElementById(id);
const canvas = $('world');
const ask = new URLSearchParams(window.location.search);

// ---- what is remembered between visits ----
const saved = { met: [], sound: true, days: 0 };
try { Object.assign(saved, JSON.parse(localStorage.getItem('floridamon-adventures') ?? '{}')); } catch { /* storage is off */ }
const met = new Set(saved.met);
const keep = () => { try { localStorage.setItem('floridamon-adventures', JSON.stringify({ ...saved, met: [...met] })); } catch { /* storage is off */ } };

const guide = await (await fetch('data/guide.json')).json();
const ui = new Ui(guide);
const sound = new Sound(saved.sound, guide);

/** Phones and small machines get a lighter picture. */
function tier() {
  if (QUALITY[ask.get('quality')]) return QUALITY[ask.get('quality')];
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const weak = (navigator.deviceMemory ?? 8) <= 3 || (navigator.hardwareConcurrency ?? 8) <= 3;
  if (weak) return QUALITY.low;
  return touch ? QUALITY.mid : QUALITY.high;
}

let view;
try { view = new View(canvas, tier()); } catch { ui.busy(0, 'This game needs WebGL 2, which this browser does not offer.'); throw new Error('No WebGL 2'); }
const input = new Input(canvas, $('stick'), { main: $('main'), second: $('second'), extra: $('extra') });
const effects = new Effects(view.quality);
view.scene.add(effects.group);
view.extras.push(effects.group);
const follow = new Follow(view.camera);

const g = { mode: 'title', place: null, life: null, player: null, people: null, story: null, weather: null, hour: 7.4, time: 0, day: 1, animal: 'american_alligator', ready: null, share: 1, blink: 0 };
const spot = new THREE.Vector3();

// ---- opening a place ----
const idsOf = (place) => [...new Set([...Object.keys(FAUNA[place.id]), ...place.animals].flatMap((id) => [id, SPECIES[id].wings].filter(Boolean)))];

/** Shows how far a place has loaded, but only to those who wait for it. */
function bar() { if (g.mode === 'select' && g.share < 1) ui.busy(g.share, `Waking up ${g.place.name}`); else ui.busy(null); }

let queue = Promise.resolve(); // one place at a time, however quickly someone changes their mind

function open(id) {
  if (g.place?.id === id && g.ready) return g.ready;
  const place = PLACES[id];
  Object.assign(g, { place, life: null, share: 0.02 });
  ui.live(false);
  ui.photo(id);
  bar();
  const ids = idsOf(place);
  let done = 0;
  const step = () => { done += 1; if (g.place === place) { g.share = Math.min(0.98, done / (ids.length + 34)); bar(); } };
  const ready = queue.then(async () => {
    if (g.place !== place) return;
    g.people?.close();
    g.people = null;
    await Promise.all([view.open(place, step), view.herd.open(ids, step)]);
    view.herd.keep(ids);
    await Promise.all(place.animals.map((a) => view.herd.dress(a)));
    if (g.place !== place) return;
    settle(g.animal);
    g.share = 1;
    bar();
    ui.live(true);
  });
  queue = ready.catch(() => {});
  g.ready = ready;
  return ready;
}

/** A fresh world round an animal that waits to be played. */
function settle(animal, day = 1) {
  const { place } = g;
  g.animal = animal;
  g.day = day;
  g.seed = Math.floor(Math.random() * 1e6);
  g.life = new Life(view, place, FAUNA[place.id], g.seed);
  g.life.time = g.time;
  const [x, z] = place.start[animal];
  const s = SPECIES[animal];
  // the nearest spot to the start where this animal can stand
  const fits = (h, px, pz) => h >= s.like[0] && h <= Math.min(s.like[1], 0.1) && !view.land.clearOf({ x: px, z: pz }, 0.5);
  const at = view.land.find(g.life.rnd, x, z, 0, 3, fits, 60) ?? view.land.find(g.life.rnd, x, z, 0, 20, fits, 400) ?? { x, z };
  g.player = new Player(animal, g.life, { x: at.x, z: at.z, yaw: place.id === 'canaveral' ? 2.6 : 0.6 });
  g.player.on = heard;
  g.life.on = seen;
  g.hour = DAYS[animal].begin;
  g.life.hour = g.hour;
  g.life.stock(g.player, true);
  g.weather = new Weather(place, g.seed);
  g.weather.on = (what, far) => { if (what === 'bolt') { sound.thunder(far); if (far < 0.8 && g.mode === 'play') g.life.alarm = { x: g.player.x + 40, z: g.player.z, r: 60, t: 1.4 }; } };
  g.people?.close();
  g.people = new People(view, place, day, g.seed);
  g.people.on = human;
  view.scene.add(g.people.group);
  view.dark.add(g.people.casters);
  effects.bits.length = 0;
  follow.reset(g.player);
  g.side = sideOf(g.player);
}

/** The side from which an animal is seen best: open, and lit by the sun. */
function sideOf(p) {
  const { land } = view;
  const far = HEROES[p.id].back * 1.2;
  let best = 0;
  let most = -1e9;
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * 6.283;
    let score = 0.5 * Math.cos(a - p.yaw - 0.8) + 0.5 * Math.cos(a - Math.atan2(view.sky.sun.x, view.sky.sun.z));
    for (let k = 0.3; k <= 1.3; k += 0.2) { const [x, z] = [p.x + Math.sin(a) * far * k, p.z + Math.cos(a) * far * k]; if (land.clearOf({ x, z }, 0.5)) score -= 3; score -= land.vegAt(x, z) * 0.3 + land.coverAt(x, z, 0) * 0.4 + Math.max(0, land.height(x, z) - p.h - 0.2); }
    if (score > most) { most = score; best = a; }
  }
  return best;
}

// ---- what happens, turned into sound, splashes and words ----
const near = (c) => { const d = Math.hypot(c.x - g.player.x, c.z - g.player.z); return { far: clamp(d / 45), pan: (-Math.cos(follow.view) * (c.x - g.player.x) + Math.sin(follow.view) * (c.z - g.player.z)) / Math.max(d, 1) }; };
const long = (c) => { const { size } = view.herd.kinds[c.s.id].head; return Math.max(...size) * c.size; };
const ring = (x, z, r, power) => view.water.drop(x, z, r, power);
const buzz = (ms) => { try { if (g.mode === 'play') navigator.vibrate?.(ms); } catch { /* not allowed here */ } };
const once = new Set();
const tell = (key, text, opts) => { if (once.has(key)) return; once.add(key); ui.hint(text, opts); };

function meet(id) { if (!met.has(id)) { met.add(id); return true; } return false; }

/** Things that happen to the animals round us. */
function seen(what, c, other) {
  if (g.mode !== 'play' && what !== 'splash' && what !== 'wake') return;
  const { far, pan } = near(c);
  if (far >= 1) return;
  const size = long(c);
  if (what === 'splash') { effects.splash(c.x, 0, c.z, size, 12); ring(c.x, c.z, size * 0.4, -0.05); sound.splash(size * 0.6, far, pan); } else if (what === 'wake') ring(c.x + Math.sin(c.yaw) * size * 0.3, c.z + Math.cos(c.yaw) * size * 0.3, Math.max(0.08, size * 0.12), -0.012);
  else if (what === 'fly') { sound.flap(0.7, far, pan); if (c.h < 0) { ring(c.x, c.z, 0.3, -0.04); effects.splash(c.x, 0, c.z, 0.4, 6); } } else if (what === 'blow') { effects.puff(c.x, 0.15, c.z, 0.7, 8); sound.burst({ type: 'highpass', from: 1500, to: 900, long: 0.5, loud: 0.2 * (1 - far) }); } else if (what === 'flee') { if (c.h < -0.05 && !c.air) { ring(c.x, c.z, size * 0.3, -0.03); sound.splash(size * 0.3, far + 0.2, pan); } if (Math.random() < 0.35) sound.speak(c, view.camera.position, follow.view); } else if (what === 'catch') { if (other.h < 0) { effects.splash(other.x, 0, other.z, long(other), 10); ring(other.x, other.z, 0.3, -0.05); sound.splash(0.3, far, pan); } if (other.s.wings) effects.feathers(other.x, other.y + 0.4, other.z, 1, 0); }
}

const DEATH = {
  eaten: (by) => [`The ${guide[by.s.id].name.toLowerCase()} caught you`, `Your body feeds the ${guide[by.s.id].name.toLowerCase()}. Nothing is wasted in the food web.`],
  hunger: () => ['You ran out of food', 'Every movement costs energy. Where prey is hard to find, animals starve.'],
  people: () => ['You were too close', 'Poaching is against the law, and it still happens.'],
};

/** Things our own animal does or feels. */
function heard(what, data) {
  const { player, story } = g;
  const p = player;
  const front = p.size * { american_alligator: 1.3, great_blue_heron: 0.6, pig_frog: 0.08 }[p.id];
  const [fx, fz] = [p.x + Math.sin(p.yaw) * front, p.z + Math.cos(p.yaw) * front];
  const wide = { american_alligator: 0.9, great_blue_heron: 0.3, pig_frog: 0.1 }[p.id];
  if (what === 'attack') { if (p.id === 'pig_frog') sound.burst({ from: 1800, to: 700, long: 0.08, loud: 0.3 }); else sound.flap(0.8); } else if (what === 'eat') {
    if (p.id === 'american_alligator') { sound.snap(); follow.shake = 1; } else sound.burst({ from: 1900, to: 300, long: 0.1, loud: 0.5 });
    sound.eat();
    buzz(35);
    if (data.h < 0 && data.y < 0.1) { effects.splash(fx, 0, fz, wide, 16); ring(fx, fz, wide * 0.5, -0.06); sound.splash(wide * 0.8); } else effects.puff(fx, p.h, fz, wide * 0.5);
    if (data.s.wings) effects.feathers(data.x, data.y + 0.4, data.z, 1, data.s.id === 'great_blue_heron' ? 1 : 0);
    effects.signs('spark', fx, p.y + HEROES[p.id].look * 0.5 + wide * 0.2, fz, wide * 0.16, 4);
    ui.find(data.s.id, meet(data.s.id) ? `New in your field guide. ${guide[data.s.id].size}` : guide[data.s.id].size);
    story?.ate(data);
  } else if (what === 'miss') { if (p.id === 'american_alligator') sound.snap(); if (p.h < 0) { effects.splash(fx, 0, fz, wide * 0.6, 8); ring(fx, fz, wide * 0.4, -0.04); sound.splash(wide * 0.5); } if (data) tell('miss', 'Missed! Move slowly and get closer first.'); } else if (what === 'fly') { sound.flap(1); if (p.h < 0) { ring(p.x, p.z, 0.4, -0.05); effects.splash(p.x, 0, p.z, 0.4, 8); } } else if (what === 'flap') sound.flap(0.45); else if (what === 'land') { if (p.h < 0) { ring(p.x, p.z, wide * 0.6, -0.05); effects.splash(p.x, 0, p.z, wide * 0.6, 8); sound.splash(wide * 0.5); } else { effects.puff(p.x, p.h, p.z, wide * 0.5); sound.burst({ type: 'lowpass', from: 300, to: 90, long: 0.12, loud: 0.3 }); } } else if (what === 'perch') { sound.flap(0.7); ui.hint('A good lookout. Tap Fly to leave.'); } else if (what === 'plunge' || what === 'dive') { ring(p.x, p.z, wide * 0.7, -0.07); effects.splash(p.x, 0, p.z, wide * 0.7, 14); sound.splash(wide * 0.8); if (what === 'dive') tell('dive', 'Under water you are hard to see. You can hold your breath for a long time.'); } else if (what === 'rise') { ring(p.x, p.z, wide * 0.5, 0.04); sound.splash(wide * 0.4); } else if (what === 'kick') { ring(p.x, p.z, wide, -0.05); sound.splash(0.15); } else if (what === 'leap') sound.burst({ from: 800, to: 300, long: 0.12, loud: 0.25 }); else if (what === 'run') sound.burst({ type: 'lowpass', from: 420, to: 120, long: 0.3, loud: 0.4 }); else if (what === 'call') {
    sound.voice(p.id, 0, 0, { most: p.callFor + 0.6, loud: 1.2 });
    effects.signs('note', fx, p.y + HEROES[p.id].look * 0.9 + wide * 0.3, fz, wide * 0.2, 3);
    // a bull's bellow makes the water dance on his back
    if (p.id === 'american_alligator' && p.h < 0) { g.dance = 2.2; buzz([60, 40, 60, 40, 60]); }
    story?.called();
  } else if (what === 'warn') { sound.hurt(); ui.hint(`${guide[data.s.id].name}! Get away!`, { bad: true, long: 1800 }); } else if (what === 'hurt') {
    sound.hurt();
    follow.shake = 1.4;
    buzz(120);
    if (p.alive) ui.hint(data.why === 'eaten' ? `The ${guide[data.by.s.id].name.toLowerCase()} grabbed you. Hide or flee!` : data.why === 'hunger' ? 'You are starving. Find food!' : 'That was close. Hide!', { bad: true }); // eslint-disable-line no-nested-ternary
  } else if (what === 'die') { g.dying = 1.7; } else if (what === 'heal') { effects.signs('heart', p.x, p.y + HEROES[p.id].look, p.z, wide * 0.2, 2); sound.chime(2); } else if (what === 'deep') tell('deep', 'Too deep to wade. Fly across, or stay near the edge.');
}

/** What people do. */
function human(what, data) {
  if (g.mode !== 'play') return;
  const { player } = g;
  if (what === 'people') ui.hint('Shots far off. Hide or get away!', { bad: true, long: 6000 });
  else if (what === 'shot') { sound.shot(clamp(Math.hypot(data.x - player.x, data.z - player.z) / 200, 0.1, 0.8)); buzz(40); } else if (what === 'near') { if (player.grace <= 0) player.lose('people'); } else if (what === 'safe') ui.hint('It is quiet again. Poaching is illegal in every Florida park.');
  else if (what === 'launch') { ui.hint('A rocket launch from Cape Canaveral, eight kilometres away.', { long: 6500 }); } else if (what === 'rumble') { sound.rumble(); follow.shake = 0.7; } else if (what === 'litter') {
    player.sick = data.kind === 'line' ? 7 : 5;
    sound.burst({ type: 'highpass', from: 2400, to: 1200, long: 0.25, loud: 0.3 });
    buzz(60);
    ui.hint({ line: 'Tangled in old fishing line! It slows you down for a while. Thousands of birds die this way.', bag: 'A plastic bag. It is not food, but turtles and birds swallow bags every day.', bottle: 'A plastic bottle. It stays in the swamp for hundreds of years.', can: 'A drink can. Small animals crawl in and cannot get out.' }[data.kind], { bad: true, long: 6500 });
  }
}

const NICE = { eat: 'Well fed', bask: 'Warm and awake', cover: 'Well hidden', high: 'What a view', mate: 'A pair' };

function tale(what, data) {
  if (what === 'goal') { ui.goal(data); setTimeout(() => { if (g.story?.goal === data && g.mode === 'play') ui.hint(data.hint, { long: 6500 }); }, 1600); } else if (what === 'done') { ui.count(data); if (NICE[data.kind]) { ui.done(); ui.cheer(NICE[data.kind]); sound.chime(3); } } else if (what === 'far') ui.hint('Too far away. Fly to the mark first.'); else if (what === 'answer') { sound.voice(data.s.id, 0.35, near(data).pan, { most: 4, rate: 1.08 }); effects.signs('note', data.x, data.y + HEROES[data.s.id].look + 0.1, data.z, HEROES[data.s.id].back * 0.05, 3); ui.hint('An answer! Your mate is on the way.'); } else if (what === 'pair') effects.signs('heart', (data.x + g.player.x) / 2, g.player.y + HEROES[data.s.id].look + 0.1, (data.z + g.player.z) / 2, HEROES[data.s.id].back * 0.06, 5);
}

// ---- screens ----
const FEARS = { american_alligator: 'People, plastic and dry years', great_blue_heron: 'Alligators, fishing line and oil', pig_frog: 'Herons, snakes, alligators and otters' };

function title() { g.mode = 'title'; ui.view('title'); input.on = false; bar(); }

function map() { g.mode = 'map'; ui.view('map'); input.on = false; bar(); }

async function select(id) {
  sound.wake();
  sound.music('home', 0.22);
  g.mode = 'select';
  ui.view('select');
  const place = PLACES[id];
  ui.choose(place.animals, pick);
  ui.chosen(g.animal, place, FEARS[g.animal]);
  ui.live(g.place?.id === id && Boolean(g.life));
  bar();
  try { await open(id); } catch (e) { console.error(e); if (g.place === place) { g.ready = null; g.place = null; ui.busy(0, 'Could not load this place. Check your connection and try again.'); } return; }
  if (g.mode === 'select' && g.place === place && g.player.id !== g.animal) settle(g.animal);
}

function pick(id) { g.animal = id; ui.chosen(id, g.place, FEARS[id]); if (g.life) settle(id); }

function start(day = 1) {
  if (!g.life) return;
  sound.wake();
  sound.music(null);
  settle(g.animal, day);
  const p = g.player;
  g.story = new Story(p, g.life, day, g.seed);
  g.story.on = tale;
  g.mode = 'play';
  g.blink = 1;
  g.wake = true;
  g.dying = 0;
  g.night = null;
  if (day > 2) g.people.spill(p);
  input.release();
  input.on = true;
  meet(p.id);
  ui.begin(p.id);
  ui.view('play');
  ui.goal(g.story.goal);
  ui.cheer(`Day ${day}`);
  const touch = window.matchMedia('(pointer: coarse)').matches;
  setTimeout(() => { if (g.mode === 'play' && g.day === day) ui.hint(day === 1 ? `${touch ? 'Drag anywhere to move. A light push is slow and quiet.' : 'WASD or drag to move. Hold C to creep.'}` : g.story.goal.hint, { long: 6000 }); }, 900);
  if (day === 1) setTimeout(() => { if (g.mode === 'play' && g.day === 1) ui.hint(g.story.goal?.hint, { long: 6500 }); }, 7600);
}

function pause() { if (g.mode !== 'play' || g.night) return; g.mode = 'paused'; input.release(); input.on = false; ui.open('paused'); }
function resume() { if (g.mode !== 'paused') return; g.mode = 'play'; input.on = true; last = performance.now(); }

const LESSONS = {
  everglades: ['Why the Everglades need water', 'About half of the old Everglades has been drained for farms and towns. Water that once crept south for months now runs through canals. Every animal you met depends on that slow flow, and Florida is working to bring it back.', null],
  paynes: ['A prairie that came back', 'Paynes Prairie was drained for cattle. Since it became a state preserve in 1971, dikes and ditches have been opened and the water spreads again. With the water came the cranes, the frogs and the alligators.', null],
  canaveral: ['Wild because it was left alone', 'The shore next to the launch pads stayed free of hotels, so sea turtles still find a dark beach. Bright lights on other beaches lead hatchlings away from the sea.', null],
};

/** The night is over: what the day was like. */
function report() {
  const { player, story, life, day, place } = g;
  saved.days += 1;
  keep();
  const own = guide[player.id];
  const facts = [[`Protecting the ${own.name.toLowerCase()}`, `${own.risk} ${own.help}`, player.id], LESSONS[place.id]];
  const eaten = Object.keys(story.eaten);
  if (eaten.length) { const id = eaten[eaten.length - 1]; facts.push([`About the ${guide[id].name.toLowerCase()}`, `${guide[id].about} ${guide[id].help}`, id]); }
  g.mode = 'report';
  input.release();
  input.on = false;
  sound.music('home', 0.2);
  const n = life.stats.eaten;
  ui.day({ title: day === 1 ? 'You lived through the day' : `Day ${day} is done`, line: `Near you, ${n === 1 ? 'one animal was' : `${n || 'no'} animals were`} eaten by others${life.stats.pairs ? ', and one new pair was formed' : ''}.`, eaten: story.eaten, meals: life.meals, fact: facts[(day - 1) % facts.length] });
}

function lost() {
  const { player } = g;
  const { why, by } = player.end;
  const [t, line] = DEATH[why](by);
  const id = why === 'eaten' ? by.s.id : player.id;
  g.mode = 'report';
  input.release();
  input.on = false;
  keep();
  const a = guide[id];
  ui.lost({ title: t, line, fact: why === 'eaten' ? [a.name, `${a.about} It eats: ${a.eats.toLowerCase()}.`, id] : [`What threatens the ${a.name.toLowerCase()}`, `${a.risk} ${a.help}`, id] });
}

const leave = () => { ['paused', 'day', 'lost'].forEach((d) => ui.close(d)); g.story = null; g.night = null; sound.music('home', 0.22); settle(g.animal); map(); };
const book = (first) => ui.book(g.place && g.mode !== 'title' ? [...Object.keys(FAUNA[g.place.id])] : Object.keys(guide), met, first);

ui.on('play', () => { sound.wake(); sound.music('home', 0.22); map(); });
ui.on('openGuide', () => book());
ui.on('openAbout', () => { ui.credits(); ui.open('about'); });
ui.on('mapBack', title);
ui.on('selectBack', map);
ui.on('go', () => start(1));
ui.on('pause', pause);
ui.on('resume', () => ui.close('paused'));
$('paused').addEventListener('close', resume);
ui.on('pausedGuide', () => book(g.animal));
ui.on('restart', () => { ui.close('paused'); start(g.day); });
ui.on('quit', leave);
ui.on('nextDay', () => { ui.close('day'); start(g.day + 1); });
ui.on('dayQuit', leave);
ui.on('again', () => { ui.close('lost'); start(g.day); });
ui.on('lostQuit', leave);
ui.on('guideClose', () => ui.close('guide'));
ui.on('aboutClose', () => ui.close('about'));
ui.on('sound', () => { saved.sound = !saved.sound; sound.set(saved.sound); ui.sound(saved.sound); keep(); });
ui.sound(saved.sound);
['day', 'lost'].forEach((d) => $(d).addEventListener('cancel', (e) => e.preventDefault()));
input.onPause = pause;
input.onTouch = () => sound.wake();
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); sound.ctx?.suspend(); sound.tune?.pause(); } else if (sound.ctx) { sound.ctx.resume(); if (sound.name) sound.tune?.play().catch(() => {}); } });

// ---- one frame ----
let last = performance.now();
let slow = 0;
let calm = 0;

/** Fewer pixels while frames take too long, more once there is room again. */
function adapt(ms) {
  if (ms > 200) return;
  slow = ms > 25 ? slow + ms : Math.max(0, slow - ms * 0.7);
  calm = ms < 18.5 ? calm + ms : 0;
  if (slow > 900 && view.scale > 0.55) { view.scale = Math.max(0.55, view.scale - 0.12); slow = 0; calm = 0; }
  if (calm > 9000 && view.scale < 1) { view.scale = Math.min(1, view.scale + 0.08); calm = 0; }
}

/** The Big Dipper firefly gives one long yellow flash while it swoops up, then waits about six seconds. */
function fireflies(dt) {
  g.life.all.forEach((c) => {
    if (!c.s.glows) return;
    c.dark = (c.dark ?? Math.random() * 6) - dt; // eslint-disable-line no-param-reassign
    if (c.dark > 0) return;
    c.dark = 5 + Math.random() * 1.6; // eslint-disable-line no-param-reassign
    effects.add('glow', c.x, c.y, c.z, { size: 0.075, vx: Math.sin(c.yaw) * 0.2, vy: -0.12, vz: Math.cos(c.yaw) * 0.2, fall: -1.3, life: 0.6 });
  });
}

/** The grass bends for whatever is near: us first, then the biggest neighbours. */
function push() {
  const list = U.uPush.value;
  const p = g.player;
  const wide = { american_alligator: 0.62, great_blue_heron: 0.26, pig_frog: 0.075 }[p.id];
  list[0].set(p.x, p.y, p.z, p.air ? 0 : wide);
  let n = 1;
  if (p.id === 'american_alligator') { const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)]; list[1].set(p.x + s * 0.85, p.y, p.z + c * 0.85, 0.4); list[2].set(p.x - s * 0.95, p.y, p.z - c * 0.95, 0.34); n = 3; }
  for (let i = 0; i < g.life.all.length && n < PUSHERS; i += 1) { const c = g.life.all[i]; if (!c.air && c.s.kind !== 'fish' && Math.hypot(c.x - p.x, c.z - p.z) < 26) { const l = long(c); if (l > 0.35) { list[n].set(c.x, c.y, c.z, l * 0.24); n += 1; } } }
  for (; n < PUSHERS; n += 1) list[n].w = 0;
}

/** From a place in the world to a place on the screen, kept inside the edges. */
function onScreen(at, high, edge = 46) {
  spot.set(at.x, at.y + high, at.z);
  const ahead = spot.clone().applyMatrix4(view.camera.matrixWorldInverse).z < 0;
  spot.project(view.camera);
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  let [x, y] = [spot.x, -spot.y];
  if (!ahead) { x = -x; y = 1; const k = 1 / Math.max(Math.abs(x), 0.3); x *= k; }
  return { x: clamp((x * 0.5 + 0.5) * w, edge, w - edge), y: clamp((y * 0.5 + 0.5) * h, 150, h - 130) };
}

function buttons() {
  const { player: p, story } = g;
  ui.button('main', { american_alligator: 'bite', great_blue_heron: 'strike', pig_frog: 'tongue' }[p.id], HEROES[p.id].main, { off: p.air || Boolean(p.perch) });
  if (p.id === 'american_alligator') ui.button('second', p.swims ? p.under ? 'rise' : 'dive' : 'run', p.swims ? p.under ? 'Rise' : 'Dive' : 'Run'); // eslint-disable-line no-nested-ternary
  else if (p.id === 'great_blue_heron') ui.button('second', 'fly', p.air ? 'Climb' : 'Fly');
  else { ui.button('second', 'leap', p.swims ? 'Kick' : 'Leap'); ui.ready(p.loading ? p.charge : 0); }
  if (story.bed) ui.button('extra', 'sleep', 'Sleep', { want: true }); else ui.button('extra', 'call', 'Call', { want: story.goal?.kind === 'mate' && Boolean(story.mate) && !story.mate.follow, hidden: p.air });
}

/** The day: goals, night, and what is shown on the page. */
function live(dt, stick, night) {
  const { player: p, story, life, people } = g;
  if (input.took('extra') && p.alive) { if (story.bed) { p.sleep(); g.night = 0; story.done(); input.release(); } else if (!p.call()) input.took('extra'); }
  story.update(dt, view.sky.sun.y);
  if (story.goal) ui.count(story.goal);
  if (people.oiled(p) && p.sick < 1) { p.sick = 4; tell('oil', 'Oil on the water. It ruins feathers and burns skin. Get out!', { bad: true, long: 6500 }); }
  if (g.night !== null && g.night !== undefined) { g.night += dt; if (g.night > 3.4 && g.mode === 'play') report(); }
  if (g.dying > 0) { g.dying -= dt; if (g.dying <= 0) lost(); }
  if (p.rest < 0.06 && p.alive) tell('tired', 'You are tired. Stay still for a while.');
  // tell the player who else is about
  g.look = (g.look ?? 0) - dt;
  if (g.look <= 0) {
    g.look = 0.5;
    let shown = false;
    for (let i = 0; i < life.all.length && !shown; i += 1) {
      const c = life.all[i];
      const l = long(c);
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (!met.has(c.s.id) && d < 4 + l * 14 && d < 45) { spot.set(c.x, c.y, c.z); if (view.frustum.containsPoint(spot)) { meet(c.s.id); keep(); ui.find(c.s.id, 'New in your field guide'); sound.chime(1); shown = true; } }
      if (d < 26 && Math.random() < 0.02) sound.speak(c, view.camera.position, follow.view);
    }
  }
  const hunter = p.alive && p.grace <= 0 ? life.all.find((c) => c.prey === p && c.state === 'hunt') : null;
  ui.mark('danger', hunter ? onScreen(hunter, 0.5) : null);
  if (hunter) tell(`hunt${hunter.s.id}`, `The ${guide[hunter.s.id].name.toLowerCase()} has seen you. ${p.id === 'pig_frog' ? 'Leap for the water or sit still in the plants.' : 'Get away!'}`, { bad: true });
  const m = story.mark();
  ui.mark('mark', m ? onScreen(m, 0) : null, m ? `${Math.round(Math.hypot(m.x - p.x, m.z - p.z))} m` : '');
  buttons();
  ui.state(p);
  const { rise, fall } = view.sky;
  const dark = g.hour < rise || g.hour > fall;
  const share = dark ? ((g.hour - fall + 24) % 24) / (24 - fall + rise) : (g.hour - rise) / (fall - rise);
  ui.clock(g.hour, g.weather.name, share, dark);
  if (stick && night > 0.9) tell('night', 'It is night. Moonlight, fireflies and frogs: many animals hunt now.');
}

function frame(now) {
  requestAnimationFrame(frame);
  const real = now - last;
  if (real < 6) return;
  last = now;
  const busy = !g.life || g.mode === 'map' || g.mode === 'paused' || g.mode === 'report';
  if (busy) { if (g.mode === 'report' && g.life) sound.update(real / 1000, { hour: g.hour, weather: g.weather, under: false, place: g.place, night: 1, still: true }); return; }
  adapt(real);
  step(Math.min(real / 1000, 0.05));
}

function step(dt) {
  const { player: p, life, weather, people, place } = g;
  const { sky, camera } = view;
  g.time += dt;
  U.uTime.value = g.time;
  const playing = g.mode === 'play';
  if (playing) g.hour = (g.hour + dt * (g.night !== null && g.night !== undefined ? 0.9 : g.story.pace(g.hour, sky.rise, sky.fall))) % 24;
  else if (g.mode === 'title') g.hour = 8 + ((g.time * 0.01) % 2);
  if (playing) weather.update(dt, g.hour, sky.sun.y); else { weather.left = 60; weather.update(dt, g.hour, sky.sun.y); }
  sky.set(g.hour, weather.cloud);
  const night = 1 - sky.day;
  const look = input.read(dt);
  life.update(dt, g.time, g.hour, playing ? p : { ...p, alive: false, seen: 0, id: '' });
  p.update(dt, playing ? look : { x: 0, y: 0 }, input, follow.view, night);
  if (people) people.update(dt, g.time, g.hour, playing ? p : { ...p, alive: false }, life);
  if (g.dance > 0) { g.dance -= dt; if (view.frame % 2 === 0) ring(p.x + (Math.random() - 0.5) * 1.3, p.z + (Math.random() - 0.5) * 1.6, 0.06, 0.03); if (view.frame % 5 === 0) effects.splash(p.x + (Math.random() - 0.5) * 0.7, 0.05, p.z + (Math.random() - 0.5) * 1.4, 0.05, 3); }
  // the water opens for us
  if (p.swims && !p.under && p.v > 0.12 && view.frame % 5 === 0) { const f = p.size * { american_alligator: 1.25, great_blue_heron: 0.1, pig_frog: 0.06 }[p.id]; ring(p.x + Math.sin(p.yaw) * f, p.z + Math.cos(p.yaw) * f, p.id === 'pig_frog' ? 0.07 : 0.2, -0.016 * clamp(p.v)); } else if (p.id === 'great_blue_heron' && p.h < 0 && !p.air && p.v > 0.1 && view.frame % 16 === 0) ring(p.x, p.z, 0.12, -0.02);
  if (playing) view.under = follow.update(dt, p, look, life);
  else {
    const h = HEROES[p.id];
    const a = g.side + (g.mode === 'title' ? Math.sin(g.time * 0.05) * 0.3 : Math.sin(g.time * 0.12) * 0.25);
    const far = h.back * (camera.aspect < 0.8 ? 1.05 : 0.86) * (g.mode === 'title' ? 1.25 : 1);
    const [x, z] = [p.x + Math.sin(a) * far, p.z + Math.cos(a) * far];
    camera.fov = 50;
    camera.position.set(x, Math.max(p.y + h.up * 0.9, Math.max(view.land.height(x, z), 0) + h.up * 0.35), z);
    // on a wide screen the animal stands to the right of its card, on a tall one above it
    const side = camera.aspect > 1.1 ? far * 0.2 : 0;
    camera.lookAt(p.x + Math.cos(a) * -side, p.y + h.look * 0.75 - (camera.aspect < 0.8 ? far * 0.15 : 0), p.z + Math.sin(a) * side);
    view.under = false;
    U.uGap.value.set(p.x, p.y + h.look * 0.6, p.z, h.back * 0.12);
  }
  if (playing) live(dt, look, night);
  if (night > 0.35) fireflies(dt);
  effects.update(dt, view.land, (x, z, size) => ring(x, z, Math.max(0.03, size * 1.4), -0.012));
  push();
  const { herd } = view;
  if (herd.kinds.big_dipper_firefly) herd.kinds.big_dipper_firefly.uniforms.uNight.value = night * 7;
  spot.set(p.x, p.y, p.z);
  view.look(spot);
  herd.begin();
  life.show(p, camera.position, view.frustum, view.focus, 60, 0);
  life.draw(camera.position, view.frustum, view.focus, view.quality.shadowReach);
  herd.end();
  // eyes open after waking and close for sleep
  const shut = g.night !== null && g.night !== undefined ? smooth(1.2, 3.2, g.night) : 0;
  if (g.wake) { g.blink = Math.max(0, g.blink - dt * 0.9); if (g.blink <= 0) g.wake = false; }
  const u = view.post.finish.u;
  u.blink.value = Math.max(shut, g.wake ? g.blink ** 2 : 0, g.dying > 0 ? smooth(1.2, 0, g.dying) : 0);
  u.hurt.value = Math.max(p.flash, p.food < 0.12 ? 0.35 : 0);
  view.draw(dt);
  sound.update(dt, { hour: g.hour, weather, under: view.under, place, night, coast: place.water.waves * smooth(-90, 40, p.x), still: !playing });
}

ui.photo('everglades');
await ui.map(select);
title();
requestAnimationFrame(frame);
window.game = { g, view, ui, step, start, settle, open, select, input, follow, sound, effects }; // for tests and for the curious
open(PLACES[ask.get('place')] ? ask.get('place') : 'everglades').catch((e) => { console.error(e); g.ready = null; g.place = null; });
