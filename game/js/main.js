// Floridamon Adventures: starts the page, opens a place, and runs the game.
import * as THREE from 'three';
import Book from './book.js';
import Follow from './camera.js';
import Climate from './climate.js';
import Crowd from './crowd.js';
import { $ } from './dom.js';
import Effects from './effects.js';
import { HEROES } from './heroes.js';
import { NERVE } from './hunt.js';
import Input from './input.js';
import Life from './life.js';
import { PUSHERS, U } from './light.js';
import { drop, get } from './load.js';
import People from './people.js';
import PLACES, { FAUNA } from './places.js';
import Player from './player.js';
import Roam, { ghost } from './roam.js';
import RoamPanel from './roam_panel.js';
import School, { SIGNS } from './school.js';
import Sharp from './sharp.js';
import Sound from './sound.js';
import SPECIES from './species.js';
import Story from './story.js';
import { Cloud } from './swarms.js';
import Ui from './ui.js';
import { clamp, inText, smooth } from './util.js';
import View, { QUALITY } from './view.js';
import Weather from './weather.js';
import foodWeb from './web.js';
import Xr, { alone, prepare } from './xr.js';

const canvas = $('world');
const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ask = new URLSearchParams(window.location.search);

// ---- what is remembered between visits ----
const saved = { met: [], ate: [], sound: true, music: true, days: 0, log: [], nerve: 'wild' };
try { Object.assign(saved, JSON.parse(localStorage.getItem('floridamon-adventures') ?? '{}')); } catch { /* storage is off */ }
const [met, ate] = [new Set(saved.met), new Set(saved.ate)];
const keep = () => { try { localStorage.setItem('floridamon-adventures', JSON.stringify({ ...saved, met: [...met], ate: [...ate] })); } catch { /* storage is off */ } };

const [guide, coast] = await Promise.all(['guide', 'map'].map((name) => get(`data/${name}.json`, 'json')));
const ui = new Ui(guide);
const sound = new Sound(saved.sound, guide, saved.music);
const book = new Book(guide, met, ate);
const school = new School(guide, saved.log);
school.onClear = keep;

/** WebGPU draws where it works; ?gpu=webgl or ?gpu=webgpu chooses by hand. */
async function modern() {
  const want = ask.get('gpu');
  if (want === 'webgl' || !navigator.gpu || alone) return null; // the browser of a headset gives its sessions to WebGL only
  try { return await (await import('./gpu.js')).openGpu(canvas, want === 'webgpu'); } catch (e) { console.warn('No WebGPU, so WebGL draws.', e); return null; }
}

const renderer = await modern();

/** Phones and small machines get a lighter picture. */
function tier() {
  if (ask.get('quality') === 'ultra') return renderer ? QUALITY.ultra : QUALITY.high;
  if (QUALITY[ask.get('quality')]) return QUALITY[ask.get('quality')];
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const weak = (navigator.deviceMemory ?? 8) <= 3 || (navigator.hardwareConcurrency ?? 8) <= 3;
  if (weak || alone) return QUALITY.low;
  return touch ? QUALITY.mid : QUALITY.high;
}

let view;
prepare(canvas);
try { view = new View(canvas, tier(), renderer); } catch { ui.busy(0, 'This game needs WebGL 2, which this browser does not offer.'); throw new Error('No WebGL 2'); }
const input = new Input(canvas, $('stick'), { main: $('main'), second: $('second'), extra: $('extra') });
const effects = new Effects(view.quality);
view.scene.add(effects.group);
const cloud = new Cloud();
view.scene.add(cloud.mesh);
const follow = new Follow(view.camera);

const g = { mode: 'title', place: null, life: null, player: null, people: null, story: null, weather: null, hour: 7.4, time: 0, day: 1, animal: Object.keys(HEROES)[0], diary: null, ready: null, share: 1, blink: 0, roam: null };
const spot = new THREE.Vector3();
const [first] = Object.keys(PLACES);

// ---- opening a place ----
const idsOf = (place) => [...new Set([...Object.keys(FAUNA[place.id]), ...place.animals, ...place.animals.flatMap((id) => HEROES[id].brings ?? [])].flatMap((id) => [id, SPECIES[id].wings, HEROES[id]?.also].filter(Boolean)).concat(Object.keys(Crowd.bodies(place))))];

/** Sharp pictures for the animal that is played, on the ground and in the air, and the bodies only it needs. */
const suit = (animal, place) => Promise.all([view.herd.dress(animal), SPECIES[animal].wings && view.herd.dress(SPECIES[animal].wings), view.herd.open(HEROES[animal].bodies?.(place.id) ?? []).then(() => Promise.all((HEROES[animal].bodies?.(place.id) ?? []).map((id) => id.startsWith(animal) && view.herd.dress(id))))]);

/** Shows how far a place has loaded, but only to those who wait for it. */
function bar() { if (['select', 'wait'].includes(g.mode) && g.share < 1) ui.busy(g.share, `Waking up ${g.place.name}`); else ui.busy(null); }

let queue = Promise.resolve(); // one place at a time, however quickly someone changes their mind

function open(id) {
  if (g.place?.id === id && g.ready) return g.ready;
  const place = PLACES[id];
  Object.assign(g, { place, life: null, share: 0.02 });
  drop();
  if (!place.animals.includes(g.animal)) [g.animal] = place.animals;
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
    await Promise.all([view.open(place, step), view.herd.open(ids, step, Crowd.bodies(place, view.quality.crowd))]);
    view.herd.keep(ids);
    if (g.place !== place) return;
    await suit(g.animal, place).catch(() => {}); // it can be played with the plain picture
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

/** A fresh world round an animal that waits to be played, or round a visitor. */
function settle(animal, day = 1, visitor = false) {
  const { place } = g;
  g.animal = animal;
  suit(animal, place).catch(() => {});
  view.post.keen = visitor ? 1 : HEROES[animal].keen ?? 1;
  U.uEars.value.x = 0; // only a bat sees with its ears
  g.day = day;
  g.seed = Math.floor(Math.random() * 1e6);
  g.life = new Life(view, place, FAUNA[place.id], g.seed);
  g.life.time = g.time;
  const [x, z] = place.start[animal];
  const s = SPECIES[animal];
  // the nearest spot to the start where this animal can stand
  const { flits } = HEROES[animal];
  const fits = (h, px, pz) => flits || (h >= s.like[0] && h <= Math.min(s.like[1], 0.1) && !view.land.clearOf({ x: px, z: pz }, 0.5));
  const at = view.land.find(g.life.rnd, x, z, 0, 3, fits, 60) ?? view.land.find(g.life.rnd, x, z, 0, 20, fits, 400) ?? { x, z };
  const from = { x: at.x, z: at.z, yaw: place.yaw ?? 0.6 };
  g.player = visitor ? ghost(from) : new Player(animal, g.life, from);
  g.player.on = heard;
  g.life.on = seen;
  Object.assign(g.life.hunt, { day, level: NERVE[saved.nerve] ?? NERVE.wild });
  g.hour = visitor ? 9 : HEROES[animal].begins?.[place.id] ?? HEROES[animal].begin;
  g.life.hour = g.hour;
  g.life.stock(g.player, true);
  g.weather = new Weather(place, g.seed);
  g.weather.on = (what, far) => { if (what === 'bolt') { sound.thunder(far); if (far < 0.8 && (g.mode === 'play' || g.mode === 'roam')) g.life.alarm = { x: g.player.x + 40, z: g.player.z, r: 60, t: 1.4 }; } };
  g.climate = new Climate(place, view.land, g.weather, g.seed, day); // climate.js: warm or cool, damp or dry
  g.life.climate = g.climate;
  g.people?.close();
  g.people = new People(view, place, day, g.seed);
  g.people.on = human;
  view.scene.add(g.people.group);
  view.dark.add(g.people.casters);
  view.extras = [effects.group, ...Object.values(g.people.rubbish).map((r) => r.mesh)];
  effects.bits.length = 0;
  follow.reset(g.player);
  g.side = visitor ? 0 : sideOf(g.player);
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
const buzz = (ms) => { try { if (g.mode === 'play') { xr.buzz(ms); navigator.vibrate?.(ms); } } catch { /* not allowed here */ } };
const once = new Set();
const tell = (key, text, opts) => { if (once.has(key)) return; once.add(key); ui.hint(text, opts); };

/** Something was eaten: its name, its entry in the guide, and the goal. */
function fed(data) {
  const { id } = data.s;
  ui.find(id, meet(id) ? `New in your field guide. ${guide[id].size}` : guide[id].size);
  ate.add(id);
  g.story?.ate(data);
}

/** One more line in the diary of this day. */
function note(list, id) { const { diary } = g; if (diary && !diary.end) diary[list][id] = (diary[list][id] ?? 0) + 1; }

/** A hunter that tries again within ten seconds is still on the same hunt. */
function hunted(by) { if (g.time - (by.seen ?? -10) >= 10) note('hunted', by.s.id); by.seen = g.time; } // eslint-disable-line no-param-reassign

function meet(id) { if (!met.has(id)) { met.add(id); return true; } return false; }

/** Things that happen to the animals round us. */
function seen(what, c, other) {
  g.roam?.saw(what, c, other);
  if (g.mode !== 'play' && g.mode !== 'roam' && what !== 'splash' && what !== 'wake') return;
  const { far, pan } = near(c);
  if (far >= 1) return;
  const size = long(c);
  if (PROWL[what]) { PROWL[what](c, far, pan, size); return; }
  if (what === 'splash') { effects.splash(c.x, 0, c.z, size, 12); ring(c.x, c.z, size * 0.4, -0.05); sound.splash(size * 0.6, far, pan); } else if (what === 'wake') ring(c.x + Math.sin(c.yaw) * size * 0.3, c.z + Math.cos(c.yaw) * size * 0.3, Math.max(0.08, size * 0.12), -0.012);
  else if (what === 'knock') [0, 0.16, 0.31].forEach((wait) => sound.burst({ from: 850, to: 420, q: 3, long: 0.07, loud: 0.5 * (1 - far), wait, pan })); // a woodpecker at work
  else if (what === 'call') sound.speak(c, view.camera.position, follow.view);
  else if (what === 'burst') { for (let i = 0; i < 6; i += 1) setTimeout(() => sound.flap(0.55 + Math.random() * 0.4, clamp(far + i * 0.05), clamp(pan + Math.random() - 0.5, -1, 1)), i * 70 + Math.random() * 60); } // a whole flock takes off
  else if (what === 'fly') { sound.flap(0.7, far, pan); if (c.h < 0) { ring(c.x, c.z, 0.3, -0.04); effects.splash(c.x, 0, c.z, 0.4, 6); } } else if (what === 'blow') { effects.puff(c.x, 0.15, c.z, 0.7, 8, 1); sound.burst({ type: 'highpass', from: 1500, to: 900, long: 0.5, loud: 0.2 * (1 - far) }); } else if (what === 'flee') { if (c.h < -0.05 && !c.air) { ring(c.x, c.z, size * 0.3, -0.03); sound.splash(size * 0.3, far + 0.2, pan); } if (Math.random() < 0.35) sound.speak(c, view.camera.position, follow.view); } else if (what === 'catch') { if (other.h < 0) { effects.splash(other.x, 0, other.z, long(other), 10); ring(other.x, other.z, 0.3, -0.05); sound.splash(0.3, far, pan); } if (other.s.wings) effects.feathers(other.x, other.y + 0.4, other.z, 1, 0); }
}

/** What a hunter gives away of itself: a twig, a swirl, its voice, its rush. */
const PROWL = {
  near(c, far, pan, size) {
    const wet = c.h < 0;
    if (wet) { ring(c.x, c.z, Math.max(0.2, size * 0.2), -0.03); sound.burst({ type: 'lowpass', from: 420, to: 120, long: 0.7, loud: 0.3, attack: 0.15, pan }); } else [0, 0.21].forEach((wait, i) => sound.burst({ from: 2600 - i * 700, to: 900, q: 1.6, long: 0.05, loud: 0.4 * (1 - far), wait, pan }));
    tell(`near${c.s.id}`, `Something is ${wet ? 'in the water' : 'moving'} close by. ${g.player.hero.sea ? 'Turn away from it.' : 'Keep still or hide until it has passed.'}`, { long: 4200 });
  },
  notice(c, far, pan) { sound.sting(); sound.voice(c.s.id, far * 0.5, pan, { most: 2.2, loud: 1.2 }); },
  rush(c, far, pan, size) {
    follow.shake = Math.max(follow.shake, 0.5 + size * 0.2);
    buzz(70);
    if (c.h < 0) { ring(c.x, c.z, Math.max(0.2, size * 0.3), -0.07); if (c.y > -0.6) effects.splash(c.x, 0, c.z, Math.min(1.6, size * 0.5), 18); sound.splash(size * 0.5, far, pan); } else sound.burst({ from: 1500, to: 300, long: 0.4, loud: 0.5 * (1 - far), pan });
  },
  lost() {},
};

const DEATH = {
  eaten: (by) => [`The ${inText(guide[by.s.id].name)} caught you`, `Your body feeds the ${inText(guide[by.s.id].name)}. Nothing is wasted in the food web.`],
  hunger: () => ['You ran out of food', 'Every movement costs energy. Where prey is hard to find, animals starve.'],
  boat: () => ['A motor boat hit you', 'Boats hurt dolphins, manatees and sea turtles every year. Slow boats give them time to dive.'],
  people: () => ['You were too close', 'Poaching is against the law, and it still happens.'],
  fire: () => ['The flames caught you', 'Most animals escape from a small planned fire. They walk aside, dig in or fly up, and find fresh food there soon after.'],
  heat: () => ['You got too hot', 'On a hot, damp day panting does not cool enough. Wild animals rest in the shade or in the water until the evening.'],
  cold: () => ['You got too cold', 'Cold water takes the warmth out of a body. In cold winters many manatees die.'],
  dry: () => ['Your skin dried out', 'Frogs drink and breathe through their wet skin. In dry air they must stay near the water.'],
  road: () => ['A car hit you', 'Roads cut through the land of many animals. Slow drivers, fences and tunnels under the road save lives.'],
};

/** What the files in heroes/ may use to be heard and seen. */
const game = { g, guide, view, sound, effects, follow, ui, ring, tell, meet, fed, buzz, onScreen: (at, high) => onScreen(at, high) };

/** Things our own animal does or feels. */
function heard(what, data) {
  const { player, story } = g;
  const p = player;
  const { hero } = p;
  const front = p.size * hero.front;
  const [fx, fz] = [p.x + Math.sin(p.yaw) * front, p.z + Math.cos(p.yaw) * front];
  const { wide } = hero;
  if (what === 'warn' || what === 'spotted') hunted(data); else if (what === 'hurt' && data.by) hunted(data.by);
  if (hero.heard?.(what, data, p, game)) return;
  if (what === 'attack') { if (p.id === 'pig_frog') sound.burst({ from: 1800, to: 700, long: 0.08, loud: 0.3 }); else sound.flap(hero.low ? 0.5 : 0.8); } else if (what === 'eat') {
    if (p.id === 'american_alligator') { sound.snap(); follow.shake = 1; } else sound.burst({ from: 1900, to: 300, long: 0.1, loud: 0.5 });
    sound.eat();
    buzz(35);
    if (hero.sea && data.y < -0.5) sound.splash(0.3); else if (data.h < 0 && data.y < 0.1) { effects.splash(fx, 0, fz, wide, 16); ring(fx, fz, wide * 0.5, -0.06); sound.splash(wide * 0.8); } else effects.puff(fx, p.h, fz, wide * 0.5);
    if (data.s.wings) effects.feathers(data.x, data.y + 0.4, data.z, 1, data.s.id === 'great_blue_heron' ? 1 : 0);
    effects.signs('spark', fx, p.y + hero.look * 0.5 + wide * 0.2, fz, wide * 0.16, 4);
    fed(data);
  } else if (what === 'miss') { if (p.id === 'american_alligator') sound.snap(); if (p.h < 0 && !p.under) { effects.splash(fx, 0, fz, wide * 0.6, 8); ring(fx, fz, wide * 0.4, -0.04); sound.splash(wide * 0.5); } if (data) tell('miss', 'Missed! Move slowly and get closer first.'); } else if (what === 'fly') { sound.flap(1); if (p.h < 0) { ring(p.x, p.z, 0.4, -0.05); effects.splash(p.x, 0, p.z, 0.4, 8); } } else if (what === 'flap') sound.flap(0.45); else if (what === 'land') { if (p.h < 0) { ring(p.x, p.z, wide * 0.6, -0.05); effects.splash(p.x, 0, p.z, wide * 0.6, 8); sound.splash(wide * 0.5); } else { effects.puff(p.x, p.h, p.z, wide * 0.5); sound.burst({ type: 'lowpass', from: 300, to: 90, long: 0.12, loud: 0.3 }); } } else if (what === 'perch') { sound.flap(0.7); ui.hint('A good lookout. Tap Fly to leave.'); } else if (what === 'plunge' || what === 'dive') { ring(p.x, p.z, wide * 0.7, -0.07); effects.splash(p.x, 0, p.z, wide * 0.7, 14); sound.splash(wide * 0.8); if (what === 'dive') tell('dive', 'Under water you are hard to see. You can hold your breath for a long time.'); } else if (what === 'rise') { ring(p.x, p.z, wide * 0.5, 0.04); sound.splash(wide * 0.4); } else if (what === 'kick') { ring(p.x, p.z, wide, -0.05); sound.splash(0.15); } else if (what === 'leap') sound.burst({ from: 800, to: 300, long: 0.12, loud: 0.25 }); else if (what === 'slide') { ring(fx, fz, wide * 0.8, -0.07); effects.splash(fx, 0, fz, wide, 18); sound.splash(wide); story?.did('slide'); } else if (what === 'run') sound.burst({ type: 'lowpass', from: 420, to: 120, long: 0.3, loud: 0.4 }); else if (what === 'call') {
    sound.voice(p.id, 0, 0, { most: p.callFor + 0.6, loud: 1.2 });
    effects.signs('note', fx, p.y + hero.look * 0.9 + wide * 0.3, fz, wide * 0.2, 3);
    // a bull's bellow makes the water dance on his back
    if (p.id === 'american_alligator' && p.h < 0) { g.dance = 2.2; buzz([60, 40, 60, 40, 60]); }
    story?.called();
  } else if (what === 'warn') { sound.sting(); ui.hint(`${guide[data.s.id].name}! Get away!`, { bad: true, long: 1800 }); } else if (what === 'spotted') ui.hint(`The ${inText(guide[data.s.id].name)} has seen you. ${hero.flight}`, { bad: true, long: 4200 });
  else if (what === 'grab') { sound.hurt(); follow.shake = 1.4; buzz([80, 40, 80]); p.flash = 1; ui.hint(`The ${inText(guide[data.s.id].name)} has got you! Press the button again and again to pull free.`, { bad: true, long: 3200 }); } else if (what === 'yank') { follow.shake = Math.max(follow.shake, 0.45); buzz(20); sound.burst({ from: 700, to: 240, long: 0.09, loud: 0.3 }); } else if (what === 'free') { sound.chime(1); ui.hint(`Free! Now get away. ${hero.flight}`, { bad: true, long: 2600 }); } else if (what === 'dodge') ui.hint(`The ${inText(guide[data.s.id].name)} missed you!`, { long: 2200 }); else if (what === 'away') { sound.chime(2); ui.cheer('You got away!'); } else if (what === 'hurt') {
    sound.hurt();
    follow.shake = 1.4;
    buzz(120);
    if (p.alive) ui.hint(data.why === 'eaten' ? `The ${inText(guide[data.by.s.id].name)} grabbed you. ${hero.flight}` : { hunger: 'You are starving. Find food!', air: 'You need air! Swim up.', boat: 'A boat hit you! Dive when you hear a motor.', fire: 'The flames burned you! Go to black ground or water.', road: 'A car hit you! Get off the road.', heat: 'The heat hurts you! Get into the shade or the water.', cold: 'The cold hurts you! Get warm.', dry: 'Your skin is too dry! Get into the water.' }[data.why] ?? 'That was close. Hide!', { bad: true }); // eslint-disable-line no-nested-ternary
  } else if (what === 'feels') ui.hint(data.tip, { bad: data.level > 1, long: 5200 }); else if (what === 'die') { g.dying = 1.7; } else if (what === 'heal') { effects.signs('heart', p.x, p.y + hero.look, p.z, wide * 0.2, 2); sound.chime(2); } else if (what === 'deep') tell('deep', 'Too deep to wade. Fly across, or stay near the edge.');
}

/** What people do. */
function human(what, data) {
  if (g.mode !== 'play' && !(g.mode === 'roam' && ['hear', 'bubbles', 'motor', 'wake', 'shot', 'rumble'].includes(what))) return; // a visitor hears it all, and nothing happens to it
  const { player } = g;
  const sign = { litter: data?.kind, harm: `${data}Hit` }[what] ?? what;
  if (SIGNS[sign] && !(['ram', 'harm'].includes(what) && player.grace > 0) && !(data?.say && g.diary?.people[sign])) note('people', sign); // what is only seen counts once a day
  if (data?.say) { // word from one of the events of the place
    if (data.bad) ui.hint(data.say, data); else if (!once.has(data.say)) { tell(data.say, data.say, data); if (data.good) sound.chime(2); }
  } else if (what === 'hear') sound.burst({ ...data, loud: data.loud * (1 - clamp(Math.hypot(data.x - player.x, data.z - player.z) / data.reach)) ** 1.5, pan: near(data).pan });
  else if (what === 'harm') { if (player.grace <= 0) player.lose(data); } else if (what === 'bubbles') for (let i = 0; i < 6; i += 1) effects.add('drop', data.x + Math.random() * 0.2, data.y + i * 0.07, data.z + Math.random() * 0.2, { size: 0.03 + Math.random() * 0.03, vy: 0.9, fall: 0, life: 2.4 });
  else if (what === 'people') ui.hint(player.hero.flits ? 'Shots far off. The birds take flight.' : player.hero.flies ? 'Shots! Fly away from the mark, or land and keep still.' : 'Shots! Stop and keep still until it is quiet.', { bad: true, long: 6000 }); // eslint-disable-line no-nested-ternary
  else if (what === 'boat') ui.hint('A motor boat! Keep swimming: under water you are safer.', { bad: true, long: 5000 });
  else if (what === 'motor') sound.burst({ type: 'lowpass', from: 210, to: 170, q: 1.4, long: 0.34, loud: 0.55 * (1 - clamp(data / 75)) ** 1.5, attack: 0.06 });
  else if (what === 'wake' && data.soft) ring(data.x, data.z, 0.7, -0.02); else if (what === 'wake') { ring(data.x, data.z, 1.1, -0.06); effects.splash(data.x, 0, data.z, 0.8, 4); }
  else if (what === 'ram') { if (player.grace <= 0) player.lose('boat'); }
  else if (what === 'shot') { sound.shot(clamp(Math.hypot(data.x - player.x, data.z - player.z) / 200, 0.1, 0.8)); buzz(40); } else if (what === 'near') { if (player.grace <= 0 && !player.hero.flits) player.lose('people'); } else if (what === 'safe') ui.hint('It is quiet again. Poaching is illegal in every Florida park.');
  else if (what === 'launch') { ui.hint('A rocket launch from Cape Canaveral, five miles away.', { long: 6500 }); } else if (what === 'rumble') { sound.rumble(); follow.shake = 0.7; } else if (what === 'litter') {
    player.sick = data.kind === 'line' ? 7 : 5;
    sound.burst({ type: 'highpass', from: 2400, to: 1200, long: 0.25, loud: 0.3 });
    buzz(60);
    ui.hint({ line: `Tangled in old fishing line! It slows you down for a while. Thousands of ${player.hero.sea ? 'sea animals' : 'birds'} die this way.`, bag: 'A plastic bag. It is not food, but turtles and birds swallow bags every day.', bottle: 'A plastic bottle. It breaks into crumbs, but it does not rot away for hundreds of years.', balloon: 'A balloon. Sea turtles take it for a jellyfish and swallow it. In Florida it is now against the law to let balloons fly away.', can: 'A drink can. Small animals crawl in and cannot get out.' }[data.kind], { bad: true, long: 6500 });
  }
}

function tale(what, data) {
  if (what === 'goal') { ui.goal(data); setTimeout(() => { if (g.story?.goal === data && g.mode === 'play' && !document.querySelector('#hint.bad.show')) ui.hint(data.hint, { long: 6500 }); }, 1600); } else if (what === 'done') { ui.count(data); if (data.nice) { ui.done(); ui.cheer(data.nice); sound.chime(3); } } else if (what === 'far') ui.hint('Too far away. Fly to the mark first.'); else if (what === 'answer') { if (HEROES[data.s.id].flits) { ui.hint('It likes your dance. Stay close together.'); return; } sound.voice(data.s.id, 0.35, near(data).pan, { most: 4, rate: 1.08 }); effects.signs('note', data.x, data.y + HEROES[data.s.id].look + 0.1, data.z, HEROES[data.s.id].back * 0.05, 3); ui.hint(HEROES[data.s.id].sea || data.s.id === 'north_american_river_otter' ? 'An answer! They are on the way.' : 'An answer! Your mate is on the way.'); } else if (what === 'pair') effects.signs('heart', (data.x + g.player.x) / 2, g.player.y + HEROES[data.s.id].look + 0.1, (data.z + g.player.z) / 2, HEROES[data.s.id].back * 0.06, 5);
}

// ---- screens ----
function title() { g.mode = 'title'; ui.view('title'); input.on = false; bar(); }

function map() { g.mode = 'map'; ui.view('map'); input.on = false; bar(); }

async function select(id) {
  sound.wake();
  g.mode = 'select';
  const place = PLACES[id];
  if (!place.animals.includes(g.animal)) [g.animal] = place.animals;
  g.web = foodWeb(place, guide);
  ui.choose(place.animals, pick);
  ui.chosen(g.animal, place, g.web);
  ui.view('select');
  ui.live(g.place?.id === id && Boolean(g.life));
  bar();
  try { await open(id); } catch (e) { console.error(e); if (g.place === place) { g.ready = null; ui.busy(0, 'Could not load this place. Check your connection and try again.'); } return; }
  if (g.mode === 'select' && g.place === place && g.player.id !== g.animal) settle(g.animal);
}

function pick(id) { g.animal = id; ui.chosen(id, g.place, g.web); if (g.life) settle(id); }

function start(day = 1) {
  if (!g.life) return;
  sound.wake();
  settle(g.animal, day);
  const p = g.player;
  g.story = new Story(p, g.life, day, g.seed);
  g.story.on = tale;
  g.diary = { place: g.place.id, animal: p.id, day, ate: g.story.eaten, hunted: {}, people: {}, hearts: 3, end: null };
  g.mode = 'play';
  if (screen() !== 'play') enter('play');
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
  ui.cheer(`${turn()} ${day}`);
  const touch = window.matchMedia('(pointer: coarse)').matches;
  setTimeout(() => { if (g.mode === 'play' && g.day === day) ui.hint(day === 1 ? xr.help ?? `${touch ? 'Drag anywhere to move. A light push is slow and quiet.' : 'WASD or drag to move. Hold C to creep.'}` : g.story.goal.hint, { long: 6000 }); }, 900);
  if (day === 1) setTimeout(() => { if (g.mode === 'play' && g.day === 1) ui.hint(g.story.goal?.hint, { long: 6500 }); }, 7600);
}

function pause() {
  if (!['play', 'roam'].includes(g.mode) || g.night) return;
  g.held = g.mode;
  g.mode = 'paused';
  input.release();
  input.on = false;
  ['watch', 'restart'].forEach((id) => { $(id).hidden = Boolean(g.roam); });
  ui.open('paused');
}
function resume() { if (g.mode !== 'paused') return; g.mode = g.held; input.on = true; last = performance.now(); }

// ---- free roam ----
/** The visitor looks on: at the start, and whenever an animal was let go or died. */
function watching() {
  view.post.keen = 1;
  g.mode = 'roam';
  input.release();
  Object.assign(input, { on: true, roams: true });
  ui.hint(null);
  panel.set(g.roam, 'watch');
}

/** The day, or the next day, of an animal that the visitor became. */
function begun() {
  const p = g.player;
  view.post.keen = p.hero.keen ?? 1;
  suit(p.id, g.place).catch(() => {});
  input.release();
  Object.assign(input, { on: true, roams: false });
  meet(p.id);
  ui.begin(p.id);
  panel.set(g.roam, 'live');
  ui.goal(g.story.goal);
  ui.cheer(g.story.at || g.story.goal?.have ? 'On it goes' : `${turn()} ${g.day}`);
  setTimeout(() => { if (g.mode === 'play' && g.roam && g.player === p) ui.hint(g.story.goal?.hint, { long: 6000 }); }, 1500);
}

/** A walk through a place as an invisible visitor. world: true goes on in the world of the day that was just played. */
function wander(world = false) {
  if (!g.life) return;
  sound.wake();
  const { player: p, story, day } = g;
  if (!world) settle(g.animal, 1, true);
  g.roam = new Roam(game, tale, heard);
  panel.garden.open();
  panel.photo.open(g.roam, panel.garden);
  panel.phone.open(g.roam);
  Object.assign(g, { story: null, diary: null, night: null, dying: 0, blink: 0, wake: false });
  Object.assign(g.roam, { onLive: begun, onGone: watching });
  if (world) g.roam.adopt(p, story, day); else g.roam.begin();
  if (screen() !== 'play') enter('play');
  ui.begin(g.animal);
  ui.view('play');
  watching();
  if (!world) { const touch = window.matchMedia('(pointer: coarse)').matches; setTimeout(() => { if (g.mode === 'roam') ui.hint(`No animal can see you. ${touch ? 'Left thumb to move, right thumb to look, tap an animal to follow it.' : 'WASD to move, drag to look, click an animal to follow it.'}`, { long: 8000 }); }, 900); }
}

/** Straight from the map into a place, as a visitor. */
async function visit(id) {
  sound.wake();
  g.mode = 'wait';
  ui.view('wait');
  ui.live(g.place?.id === id && Boolean(g.life));
  bar();
  try { await open(id); } catch (e) { console.error(e); if (g.mode === 'wait') { g.ready = null; back('map'); ui.busy(0, 'Could not load this place. Check your connection and try again.'); } return; }
  if (g.mode === 'wait' && g.place.id === id) wander();
}

const plots = { // what a caretaker left standing in each place
  all: (() => { try { return JSON.parse(localStorage.getItem('floridamon-gardens') ?? '{}'); } catch { return {}; } })(),
  get(id) { return this.all[id]; },
  set(id, state) { this.all[id] = state; try { localStorage.setItem('floridamon-gardens', JSON.stringify(this.all)); } catch { /* storage is off */ } },
};
const panel = new RoamPanel(ui, {
  input,
  release: () => { g.roam.release(); watching(); },
  read: (id) => { g.held = g.mode; g.mode = 'paused'; input.on = false; card('guide', id); },
  album: () => { g.held = g.mode; g.mode = 'paused'; input.on = false; card('album'); },
  place: (id) => PLACES[id]?.name ?? '',
  hour: (h) => { g.hour = h; },
}, game, plots);
input.onTap = (x, y) => { if (g.mode !== 'roam') return; const box = canvas.getBoundingClientRect(); panel.tap((x - box.left) / box.width, (y - box.top) / box.height); };

/** Closes the diary of a day and keeps it, but not more than the last 60. */
function finish(end) {
  Object.assign(g.diary, { hearts: g.player.hearts, end });
  saved.log.push(g.diary);
  if (saved.log.length > 60) saved.log.shift();
  keep();
}

/** Some animals sleep by day: their day is a night. */
const turn = () => ((g.player.hero.begins?.[g.place.id] ?? g.player.hero.begin) > 15 ? 'Night' : 'Day');

/** The night is over: what the day was like. */
function report() {
  if (g.roam) { g.roam.morning(); begun(); return; }
  const { player, story, life, day, place } = g;
  saved.days += 1;
  finish(null);
  const own = guide[player.id];
  const facts = [[`Protecting the ${inText(own.name)}`, `${own.risk} ${own.help}`, player.id], player.hero.lessons?.[place.id] ?? place.lesson];
  const eaten = Object.keys(story.eaten);
  if (eaten.length) { const id = eaten[eaten.length - 1]; facts.push([`About the ${inText(guide[id].name)}`, `${guide[id].about} ${guide[id].help}`, id]); }
  g.mode = 'report';
  input.release();
  input.on = false;
  const n = life.stats.eaten;
  const time = turn().toLowerCase();
  $('nextDay').textContent = `Next ${time}`;
  ui.day({
    title: day === 1 ? `You lived through the ${time}` : `${turn()} ${day} is done`,
    line: `${own.name}, ${place.name}, ${time} ${day}`,
    fed: player.hero.fed ?? (player.hero.flits ? 'You drank from' : 'You ate'),
    crumbs: player.hero.crumbs?.(player),
    diary: g.diary,
    others: `Near you, ${n === 1 ? 'one animal was' : `${n || 'no'} animals were`} eaten by others${life.stats.pairs ? ', and one new pair was formed' : ''}.`,
    meals: life.meals,
    fact: facts[(day - 1) % facts.length],
  });
}

function lost() {
  const { player } = g;
  const { why, by } = player.end;
  const [t, line] = (player.hero.ends?.[why] ?? DEATH[why])(by, g.place.id);
  if (g.roam) { g.roam.lost(); watching(); ui.hint(`${t}. You are a visitor again.`, { bad: true, long: 6500 }); return; }
  const id = why === 'eaten' ? by.s.id : player.id;
  g.mode = 'report';
  input.release();
  input.on = false;
  finish(why);
  const a = guide[id];
  ui.lost({ title: t, line, diary: g.diary, fact: why === 'eaten' ? [a.name, `${a.about} It eats: ${inText(a.eats)}.`, id] : [`What threatens the ${inText(a.name)}`, `${a.risk} ${a.help}`, id] });
}

// ---- the back button ----
// Every screen and card is a step in the history of the browser, so that its back button does the same as the arrow on the page. A state holds the way that led there: ['title', 'map', 'select', 'play'].
const CARDS = ['guide', 'about', 'album'];
const way = () => window.history.state?.way ?? ['title'];
const screen = () => way().at(-1);
const address = (place) => `${window.location.pathname}${window.location.search}${place ? `#${place}` : ''}`;

/** One step further. */
function enter(name) { window.history.pushState({ way: [...way(), name], place: g.place?.id }, '', address(['select', 'play'].includes(name) ? g.place.id : null)); }

/** Back to a screen that is on the way, or straight there if it is not. */
function back(name) {
  const at = way().lastIndexOf(name);
  if (at >= 0) { window.history.go(at + 1 - way().length); return; }
  window.history.replaceState({ way: [name] }, '', address());
  arrive();
}

/** Leaves the day, for the choice of an animal or the map. */
function leave() {
  ['paused', 'day', 'lost'].forEach((d) => ui.close(d));
  if (g.roam) { panel.photo.close(); panel.phone.close(); panel.garden.close(); panel.set(null, null); input.roams = false; }
  Object.assign(g, { story: null, night: null, diary: null, roam: null });
  settle(g.animal);
}

/** Shows what the history says. */
function arrive() {
  const { state } = window.history;
  if (!state) { land(); return; } // somebody typed another place into the address
  const name = screen();
  const card = CARDS.find((d) => way().includes(d));
  CARDS.forEach((d) => { if (d !== card) ui.close(d); });
  if (card) { if (!$(card).open) openCard(card); if (card === 'guide' && $('guide').classList.contains('reads') !== (name === 'entry')) book.reads(name === 'entry'); return; }
  if (['play', 'roam'].includes(g.mode) && name !== 'play') { pause(); window.history.forward(); return; } // the first step back only stops the game
  if (name === 'play') { if (!g.story && !g.roam) window.history.back(); return; } // a day that is over cannot be entered again
  if (g.story || g.roam) { g.mode = 'map'; leave(); }
  if (name === 'title') title(); else if (name === 'map') map(); else select(state.place);
}

/** The first screen: the title, or the choice of an animal for a link that names a place (#paynes) or an animal there (#paynes/pig_frog), with the way there behind it. */
function land() {
  const [id, animal] = window.location.hash.slice(1).split('/');
  window.history.replaceState({ way: ['title'] }, '', address());
  if (!PLACES[id]) { title(); return; }
  if (PLACES[id].animals.includes(animal)) g.animal = animal;
  enter('map');
  select(id);
  enter('select');
}

function openCard(name, id = g.mode === 'title' ? null : g.animal) {
  const place = (g.place ?? PLACES[first]).id;
  if (name === 'guide') book.show(place, id); else if (name === 'album') panel.photo.fill(); else school.show(place);
  ui.open(name);
}

function card(name, id) { openCard(name, id); enter(name); }

window.addEventListener('popstate', arrive);
CARDS.forEach((d) => $(d).addEventListener('close', () => { if (way().includes(d)) back(way()[way().indexOf(d) - 1]); if (g.roam && !$('paused').open) resume(); }));
$('guide').addEventListener('cancel', (e) => { if (screen() === 'entry') { e.preventDefault(); back('guide'); } });
book.onRead = () => enter('entry');

let visits = false; // whether the map leads into free roam
const toMap = (roams) => { visits = roams; $('mapTitle').textContent = roams ? 'Where do you want to look round?' : 'Where do you want to live?'; sound.wake(); enter('map'); map(); };
ui.on('play', () => toMap(false));
ui.on('openRoam', () => toMap(true));
ui.on('visit', () => { if (g.life) wander(); });
ui.on('watch', () => { ui.close('paused'); wander(true); });
ui.on('openGuide', () => card('guide'));
ui.on('openSchool', () => { school.tab('school'); card('about'); });
ui.on('openAbout', () => { school.tab('real'); card('about'); });
ui.on('mapBack', () => back('title'));
ui.on('selectBack', () => back('map'));
$('pick').addEventListener('submit', (e) => { e.preventDefault(); if (g.life) start(1); else if (!g.ready) select(g.place.id); }); // or tries again to load the place
ui.on('pause', pause);
ui.on('resume', () => ui.close('paused'));
$('paused').addEventListener('close', resume);
ui.on('pausedGuide', () => card('guide'));
ui.on('restart', () => { ui.close('paused'); start(g.day); });
['quit', 'dayQuit', 'lostQuit'].forEach((id) => ui.on(id, () => back('map')));
ui.on('nextDay', () => { ui.close('day'); start(g.day + 1); });
ui.on('again', () => { ui.close('lost'); start(g.day); });
ui.on('guideBack', () => back('guide'));
ui.on('guideClose', () => ui.close('guide'));
ui.on('aboutClose', () => ui.close('about'));
document.querySelectorAll('.nerve').forEach((b) => b.addEventListener('click', () => {
  const all = Object.keys(NERVE);
  saved.nerve = all[(all.indexOf(saved.nerve) + 1) % all.length];
  if (g.life) g.life.hunt.level = NERVE[saved.nerve];
  ui.nerve(saved.nerve);
  keep();
}));
ui.on('sound', () => { saved.sound = !saved.sound; sound.set(saved.sound); ui.sound(saved.sound); keep(); });
ui.sound(saved.sound);
ui.on('music', () => { saved.music = !saved.music; sound.score.on = saved.music; ui.music(saved.music); keep(); });
ui.music(saved.music);
setInterval(() => sound.score.tend(0.25, { mode: g.mode, place: g.place, night: view.sky ? 1 - view.sky.day : 0, rain: g.weather?.rain ?? 0, danger: g.mode === 'play' ? g.life?.hunt.danger ?? 0 : 0, photo: panel.photo.on, done: $('day').open }), 250);
['day', 'lost'].forEach((d) => $(d).addEventListener('cancel', (e) => e.preventDefault()));
input.onPause = pause;
input.onTouch = () => sound.wake();
document.addEventListener('visibilitychange', () => { if (document.hidden && xr.session && !xr.paged) return; if (document.hidden) { pause(); sound.ctx?.suspend(); sound.score.hush(true); } else if (sound.ctx) { sound.ctx.resume(); sound.score.hush(false); } });

// ---- one frame ----
let last = performance.now();
const sharp = new Sharp();

/** The Big Dipper firefly gives one long yellow flash while it swoops up, then waits about six seconds. */
function fireflies(dt) {
  const flash = (c) => {
    c.dark = (c.dark ?? Math.random() * 6) - dt; // eslint-disable-line no-param-reassign
    if (c.dark > 0) return;
    c.dark = (5 + Math.random() * 1.6) / g.climate.quick; // eslint-disable-line no-param-reassign
    effects.add('glow', c.x, c.y, c.z, { size: clamp(0.011 * Math.hypot(c.x - view.camera.position.x, c.y - view.camera.position.y, c.z - view.camera.position.z), 0.014, 0.075), vx: Math.sin(c.yaw) * 0.2, vy: -0.12, vz: Math.cos(c.yaw) * 0.2, fall: -1.3, life: 0.6 });
  };
  g.life.all.forEach((c) => { if (c.s.glows) flash(c); });
  g.life.crowd.bands.forEach((b) => { if (b.s.glows) b.list.forEach((m) => { if (m.show > 0.5) flash(m); }); });
}

/** The grass bends for whatever is near: us first, then the biggest neighbours. */
function push() {
  const list = U.uPush.value;
  const p = g.player;
  list[0].set(p.x, p.y, p.z, p.air ? 0 : p.hero.push);
  let n = 1;
  if (p.id === 'american_alligator') { const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)]; list[1].set(p.x + s * 0.85, p.y, p.z + c * 0.85, 0.4); list[2].set(p.x - s * 0.95, p.y, p.z - c * 0.95, 0.34); n = 3; }
  for (let i = 0; i < g.life.all.length && n < PUSHERS; i += 1) { const c = g.life.all[i]; if (!c.air && c.s.kind !== 'fish' && Math.hypot(c.x - p.x, c.z - p.z) < 26) { const l = long(c); if (l > 0.35) { list[n].set(c.x, c.y, c.z, l * 0.24); n += 1; } } }
  for (; n < PUSHERS; n += 1) list[n].w = 0;
}

/** From a place in the world to a place on the screen, kept inside the edges. */
function onScreen(at, high, edge = 46) {
  spot.set(at.x, at.y + high, at.z);
  if (xr.on) { const pin = xr.pin(spot); if (pin) return pin; }
  const ahead = spot.clone().applyMatrix4(view.camera.matrixWorldInverse).z < 0;
  spot.project(view.camera);
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  let [x, y] = [spot.x, -spot.y];
  if (!ahead) { x = -x; y = 1; const k = 1 / Math.max(Math.abs(x), 0.3); x *= k; }
  x = clamp((x * 0.5 + 0.5) * w, edge, w - edge);
  return { x, y: clamp((y * 0.5 + 0.5) * h, 150, Math.max(150, h - (x > w - 160 ? 210 : 130))) }; // never over the buttons
}

function buttons() {
  const { player: p, story } = g;
  const { hero } = p;
  const wants = story.goal?.kind === 'mate' && Boolean(story.mate) && !story.mate.follow && Math.hypot(story.mate.x - p.x, story.mate.z - p.z) < (hero.mate.heard ?? 1e9);
  const set = { main: [...hero.main, { off: p.air || Boolean(p.perch) }], extra: ['call', 'Call', { want: wants, hidden: p.air }] };
  if (hero.low) set.second = p.swims ? [p.under ? 'rise' : 'dive', p.under ? 'Rise' : 'Dive'] : ['run', 'Run'];
  else if (hero.flies) set.second = ['fly', p.air ? 'Climb' : 'Fly'];
  else Object.assign(set, { second: ['leap', p.swims ? 'Kick' : 'Leap'], ready: p.loading ? p.charge : 0 });
  Object.assign(set, hero.buttons?.(p, story));
  if (story.bed) set.extra = ['sleep', 'Sleep', { want: true }];
  if (p.jaws) Object.assign(set, { main: ['run', 'Pull free', { want: true }], extra: ['call', 'Call', { hidden: true }] });
  ['main', 'second', 'extra'].forEach((k) => ui.button(k, ...set[k]));
  ui.ready(set.ready ?? 0);
}

/** The day: goals, night, and what is shown on the page. */
function live(dt, stick, night) {
  const { player: p, story, life, people } = g;
  if (input.took('extra') && p.alive) { if (story.bed) { p.sleep(); g.night = 0; story.done(); input.release(); } else if (!p.call()) input.took('extra'); }
  story.update(dt, view.sky.sun.y);
  if (story.goal) ui.count(story.goal);
  if (people.oiled(p) && p.sick < 1) { p.sick = 4; note('people', 'oil'); tell('oil', 'Oil on the water. It ruins feathers and burns skin. Get out!', { bad: true, long: 6500 }); }
  if (g.night !== null && g.night !== undefined) { g.night += dt; if (g.night > 3.4 && g.mode === 'play') report(); }
  if (g.dying > 0) { g.dying -= dt; if (g.dying <= 0) lost(); }
  if (g.player !== p) return; // in free roam the visitor looks on at once
  if (p.rest < 0.06 && p.alive) tell('tired', 'You are tired. Stay still for a while.');
  // tell the player who else is about
  g.look = (g.look ?? 0) - dt;
  if (g.look <= 0) {
    g.look = 0.5;
    ui.air(...g.climate.words(p), p.body.sign);
    let shown = false;
    for (let i = 0; i < life.all.length && !shown; i += 1) {
      const c = life.all[i];
      const l = long(c);
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (!met.has(c.s.id) && d < 4 + l * 14 && d < 45) { spot.set(c.x, c.y, c.z); if (view.frustum.containsPoint(spot)) { meet(c.s.id); keep(); ui.find(c.s.id, 'New in your field guide'); sound.chime(1); shown = true; } }
      if (d < 26 && Math.random() < 0.02) sound.speak(c, view.camera.position, follow.view);
    }
  }
  const hunter = p.alive && p.grace <= 0 && !p.jaws ? life.all.find((c) => c.prey === p && ['hunt', 'dive', 'strike'].includes(c.state)) : null;
  const { by } = life.hunt;
  const looks = !hunter && by && ['search', 'lost'].includes(by.hunts) && Math.hypot(by.x - p.x, by.z - p.z) < 26 ? by : null; // somebody is searching: how far it has made us out
  ui.mark('eye', looks ? onScreen(looks, 0.5) : null);
  if (looks) ui.eye(looks.eye);
  ui.free(p.jaws ? p.jaws.k : 0);
  const threat = hunter ?? (p.alive ? people.threat : null);
  ui.mark('danger', threat ? onScreen(threat, 0.5) : null);
  if (hunter && !hunter.hunts) tell(`hunt${hunter.s.id}`, `The ${inText(guide[hunter.s.id].name)} has seen you. ${p.hero.flight}`, { bad: true });
  if (p.alive) p.hero.show?.(dt, p, game);
  if (p.food < 0.2 && p.alive) tell(`food${g.day}`, 'You are very hungry. Eat soon, or you lose a heart. The mark shows food.', { bad: true, long: 6500 });
  if (p.breath < 0.25 && p.alive) tell(`air${g.day}`, 'You need air. Leap, or let go to float up.', { bad: true });
  const m = story.mark();
  ui.mark('mark', m ? onScreen(m, 0) : null, m ? p.hero.paces?.(p, m) ?? `${Math.round(Math.hypot(m.x - p.x, m.z - p.z) * 3.28)} ft` : '');
  buttons();
  ui.state(p);
  const { rise, fall } = view.sky;
  const dark = g.hour < rise || g.hour > fall;
  const share = dark ? ((g.hour - fall + 24) % 24) / (24 - fall + rise) : (g.hour - rise) / (fall - rise);
  ui.clock(g.hour, g.weather.name, share, dark);
  if (g.climate.day.news && g.climate.time > 12) tell(`sky${g.day}`, g.climate.day.news, { long: 6000 });
  if (stick && night > 0.9 && !threat) tell('night', `It is night. ${!g.place.open && view.land.height(p.x, p.z) < -1.5 ? 'Dark water' : g.place.night ?? 'Moonlight, fireflies and frogs'}: many animals hunt now.`);
}

/** What a visitor sees on the page. */
function looking(dt) {
  const { roam, weather } = g;
  const { rise, fall } = view.sky;
  const dark = g.hour < rise || g.hour > fall;
  ui.clock(g.hour, weather.name, dark ? ((g.hour - fall + 24) % 24) / (24 - fall + rise) : (g.hour - rise) / (fall - rise), dark);
  if (roam.lead) { const { c } = roam.lead; const h = g.life.all.find((k) => k.prey === c && k !== c && ['hunt', 'dive', 'strike'].includes(k.state)); ui.mark('danger', h ? onScreen(h, 0.5) : null); }
  const { hand } = panel.garden;
  ui.mark('mark', hand?.at ? onScreen({ x: hand.at.x, y: Math.max(view.land.height(hand.at.x, hand.at.z), view.under ? -99 : 0), z: hand.at.z }, 0) : null, hand?.k.name ?? '');
  if (view.frame % 15 === 0) ui.air(...g.climate.words(g.player), null);
  panel.update(dt, g.hour);
}

/** Is there nothing to play or to look at? */
function rests(real) {
  const busy = !g.life || g.mode === 'map' || g.mode === 'paused' || g.mode === 'report';
  if (busy && g.mode === 'report' && g.life) sound.update(real / 1000, { hour: g.hour, weather: g.weather, under: false, place: g.place, night: 1, still: true });
  return busy;
}

function frame(now) {
  requestAnimationFrame(frame);
  const real = now - last;
  if (real < 6) return;
  last = now;
  if (xr.on || rests(real)) return; // xr.js keeps its own time
  if (panel.photo.film) { panel.photo.expose(step); return; }
  view.scale = sharp.next(real);
  step(Math.min(real / 1000, 0.05));
}

function step(dt) {
  const { player: p, life, weather, people, place } = g;
  const { sky, camera } = view;
  g.time += dt;
  U.uTime.value = g.time;
  const playing = g.mode === 'play';
  const { roam } = g;
  const roams = g.mode === 'roam';
  if (xr.on) { panel.photo.put(false); panel.phone.put(false); } // they are made for a page
  if (playing) g.hour = (g.hour + dt * (g.night !== null && g.night !== undefined ? 0.9 : (roam ? roam.hours(g.story.pace(g.hour, sky.rise, sky.fall)) : g.story.pace(g.hour, sky.rise, sky.fall)))) % 24;
  else if (roams) g.hour = (g.hour + dt * roam.hours()) % 24;
  else if (g.mode === 'title') g.hour = 8 + ((g.time * 0.01) % 2);
  if (roam?.kind) weather.left = 60;
  if (playing || roams) weather.update(dt, g.hour, sky.sun.y); else { weather.left = 60; weather.update(dt, g.hour, sky.sun.y); }
  sky.set(g.hour, weather.cloud);
  g.climate.update(dt, g.hour, sky);
  const night = 1 - sky.day;
  const look = input.read(dt);
  const { cam } = panel.phone.cam?.on ? panel.phone : panel.photo;
  if (cam?.film) Object.assign(look, { x: 0, y: 0, turn: 0, tilt: 0, zoom: 0 }); // nobody moves while the shutter is open
  if (!roams) p.look = playing ? follow.view : Math.atan2(p.x - camera.position.x, p.z - camera.position.z); // where the eye looks: most of the many gather there
  const threat = playing && people?.threat;
  life.hunt.near = threat ? 0.25 + 0.65 * clamp(1.1 - Math.hypot(threat.x - p.x, threat.z - p.z) / 60) : 0;
  if (roams) { panel.press(input); roam.steer(look, input); }
  if (roam && (playing || roams)) panel.garden.update(dt, g.time, g.hour);
  life.update(dt, g.time, g.hour, playing || roams ? p : { ...p, alive: false, seen: 0, id: '' });
  p.rain = weather.rain;
  p.shown = !playing; // in the menu
  p.update(dt, playing ? look : { x: 0, y: 0 }, input, follow.view, night);
  if (playing) g.climate.body(p, dt);
  if (people) people.update(dt, g.time, g.hour, playing || roams ? p : { ...p, alive: false }, life);
  if (g.dance > 0) { g.dance -= dt; if (view.frame % 2 === 0) ring(p.x + (Math.random() - 0.5) * 1.3, p.z + (Math.random() - 0.5) * 1.6, 0.06, 0.03); if (view.frame % 5 === 0) effects.splash(p.x + (Math.random() - 0.5) * 0.7, 0.05, p.z + (Math.random() - 0.5) * 1.4, 0.05, 3); }
  // the water opens for us
  if (p.swims && !p.under && p.hero.wake && p.v > 0.12 && view.frame % 5 === 0) { const f = p.size * p.hero.wake; ring(p.x + Math.sin(p.yaw) * f, p.z + Math.cos(p.yaw) * f, p.id === 'pig_frog' ? 0.07 : 0.2, -0.016 * clamp(p.v)); } else if (p.id === 'great_blue_heron' && p.h < 0 && !p.air && p.v > 0.1 && view.frame % 16 === 0) ring(p.x, p.z, 0.12, -0.02);
  if (playing) view.under = follow.update(dt, p, look, life);
  else if (roams) { view.under = roam.update(dt, cam.on ? cam.slow(look) : look, input); if (cam.on) cam.update(dt); }
  else {
    const h = HEROES[p.id];
    const a = g.side + (g.mode === 'title' ? Math.sin(g.time * 0.05) * 0.3 : Math.sin(g.time * 0.12) * 0.25);
    let far = h.back * (camera.aspect < 0.8 ? 1.05 : 0.86) * (g.mode === 'title' || camera.aspect < 0.6 ? 1.25 : 1);
    let down = camera.aspect < 0.8 ? 0.15 : 0; // on a tall screen the animal stands above its card, so we look at a point below it
    let aside = camera.aspect > 1.1 ? 0.2 : 0; // and on a wide one to the right of it
    if (g.mode === 'select') {
      const [from, to, card] = ui.room();
      const half = Math.tan((25 * Math.PI) / 180);
      if (aside) aside = card * half * camera.aspect;
      else if (down && to - from > 0.09) { far *= clamp(0.3 / (to - from), 1, 1.7); down = (1 - from - to) * half; }
    }
    const [x, z] = [p.x + Math.sin(a) * far, p.z + Math.cos(a) * far];
    camera.fov = 50;
    camera.position.set(x, Math.max(p.y + h.up * 0.9, (h.below ? view.land.height(x, z) : Math.max(view.land.height(x, z), 0)) + h.up * 0.35), z);
    camera.lookAt(p.x - Math.cos(a) * far * aside, p.y + h.look * 0.75 - far * down, p.z + Math.sin(a) * far * aside);
    view.under = Boolean(h.below);
    U.uGap.value.set(p.x, p.y + h.look * 0.6, p.z, h.back * 0.12);
  }
  if (playing) live(dt, look, night);
  if (roams) looking(dt);
  if (night > 0.35) fireflies(dt);
  effects.below(dt, camera.position, life, p);
  effects.update(dt, view.land, (x, z, size) => ring(x, z, Math.max(0.03, size * 1.4), -0.012));
  push();
  const { herd } = view;
  if (herd.kinds.big_dipper_firefly) herd.kinds.big_dipper_firefly.uniforms.uNight.value = night * 7;
  spot.set(p.x, p.y, p.z);
  view.look(spot);
  // quick movement smears as on film, but not the animal the eye follows, and never for people who asked for less motion
  view.post.shutter = still || g.mode === 'title' || g.mode === 'select' ? 0 : 1 / 125;
  view.post.mover.at.set(p.x, p.y + (HEROES[p.id]?.look ?? 0) * 0.6, p.z);
  view.post.mover.size = roams ? 0 : p.size * 0.6;
  herd.begin();
  if (!p.ghost) life.show(p, camera.position, view.frustum, view.focus, 60, 0);
  life.draw(camera.position, view.frustum, view.focus, view.quality.shadowReach);
  cloud.draw(life.swarms, camera, canvas.height);
  herd.end();
  // eyes open after waking and close for sleep
  const shut = g.night !== null && g.night !== undefined ? smooth(1.2, 3.2, g.night) : 0;
  if (g.wake) { g.blink = Math.max(0, g.blink - dt * 0.9); if (g.blink <= 0) g.wake = false; }
  const u = view.post.finish.u;
  const { x: ex, y: ey, z: ez } = view.camera.position;
  view.post.shade = g.climate.at(ex, ey, ez).shade;
  u.blink.value = Math.max(shut, g.wake ? g.blink ** 2 : 0, g.dying > 0 ? smooth(1.2, 0, g.dying) : 0);
  u.hurt.value = Math.max(p.flash, p.food < 0.12 ? 0.35 : 0);
  // the heart beats faster the nearer it comes, and the picture closes in with every beat
  const { danger } = life.hunt;
  g.beat = danger > 0.12 && playing ? (g.beat ?? 0) + dt * (0.95 + danger * 1.5) : 0;
  if (g.beat >= 1) { g.beat %= 1; sound.heart(danger); if (danger > 0.8) buzz(18); }
  u.fear.value = playing ? danger * (still ? 0.8 : 0.72 + 0.28 * Math.exp(-g.beat * 5)) : 0;
  view.draw(dt);
  panel.phone.send(performance.now());
  sound.update(dt, { hour: g.hour, weather, climate: g.climate, under: view.under, place, night, coast: place.water.waves * smooth(-90, 40, p.x), still: !playing && !roams, danger: playing ? danger : 0 });
}

const xr = new Xr({ g, view, input, ui, follow, effects, step, rests, pause });
ui.map(coast, (id) => { if (visits) { visit(id); return; } select(id); enter('select'); });
land();
requestAnimationFrame(frame);
window.game = { g, view, ui, step, start, settle, open, select, input, panel, follow, sound, effects, book, school, xr }; // for tests and for the curious
if (!g.place) { const id = PLACES[ask.get('place')] ? ask.get('place') : first; open(id).catch((e) => { console.error(e); g.ready = null; }); }
