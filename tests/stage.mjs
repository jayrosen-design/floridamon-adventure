// The living world of a place without a screen: the real land, plants, animals, weather and people, but nothing is drawn.
import { readFileSync } from 'node:fs';
import Climate from '../game/js/climate.js';
import Crowd from '../game/js/crowd.js';
import Flora from '../game/js/flora.js';
import { HEROES } from '../game/js/heroes.js';
import Land from '../game/js/land.js';
import Life from '../game/js/life.js';
import { openPack, openSurvey } from '../game/js/load.js';
import People from '../game/js/people.js';
import PLACES from '../game/js/places.js';
import Player from '../game/js/player.js';
import Sky from '../game/js/sky.js';
import { SPECIES } from '../game/js/species.js';
import Story from '../game/js/story.js';
import Weather from '../game/js/weather.js';

// the game fetches its data; here it is read from the folder
globalThis.fetch = async (url) => { const b = readFileSync(new URL(`../game/${url}`, import.meta.url)); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };

const plant = async (rule) => {
  const { head, read } = await openPack(`data/plants/${rule.id}.txt`);
  const pos = read('pos', Int16Array);
  let high = 0;
  for (let v = 0; v < head.lods[0].v[1]; v += 1) if (pos[v * 4 + 1] > pos[high * 4 + 1]) high = v;
  return { id: rule.id, head, tall: head.tall, top: head.top, wide: head.wide, float: rule.float ?? false, tip: [0, 1, 2].map((n) => (pos[high * 4 + n] / 32767) * head.reach) };
};

/** Everything about a place that stays the same from day to day. */
export async function open(id) {
  const place = PLACES[id];
  const land = new Land(place, await openSurvey(`data/places/${id}.txt`));
  const flora = Object.assign(Object.create(Flora.prototype), { place, land, kinds: await Promise.all(place.plants.map(plant)) });
  const kinds = {};
  await Promise.all([...new Set([...Object.keys(place.fauna), ...place.animals, ...place.animals.flatMap((a) => [...(HEROES[a].brings ?? []), ...(HEROES[a].comes?.(place.id) ?? [])])].flatMap((a) => [a, SPECIES[a].wings, HEROES[a]?.also].filter(Boolean)).concat(place.animals.flatMap((a) => HEROES[a].bodies?.(id) ?? []), Object.keys(Crowd.bodies(place))))].map(async (a) => { kinds[a] = { id: a, head: (await openPack(`data/animals/${a}.txt`)).head }; }));
  return { place, land, flora, herd: { kinds }, frame: 0 };
}

/** One day of one animal. step(dt, stick) moves everything on; press and hold are the buttons. */
export function begin(view, animal, { day = 1, seed = 5 } = {}) {
  const { place, land } = view;
  const life = new Life(view, place, place.fauna, seed);
  life.time = 0;
  const [x, z] = place.start[animal];
  const s = SPECIES[animal];
  const fits = (h, px, pz) => HEROES[animal].flits || (h >= s.like[0] && h <= Math.min(s.like[1], 0.1) && !land.clearOf({ x: px, z: pz }, 0.5));
  const at = land.find(life.rnd, x, z, 0, 3, fits, 60) ?? land.find(life.rnd, x, z, 0, 20, fits, 400) ?? { x, z };
  const p = new Player(animal, life, { x: at.x, z: at.z, yaw: place.yaw ?? 0.6 });
  const w = { view, place, land, life, p, day, hour: HEROES[animal].begins?.[place.id] ?? HEROES[animal].begin, time: 0, asleep: false, log: [] };
  const say = (...a) => w.log.push(`${w.time.toFixed(0)}s ${w.hour.toFixed(1)}h ${a.filter((v) => v !== undefined && v !== '').join(' ')}`);
  life.hour = w.hour;
  life.stock(p, true);
  const weather = new Weather(place, seed);
  const people = new People(view, place, day, seed);
  const sky = new Sky();
  sky.settle(place);
  const story = new Story(p, life, day, seed);
  const climate = new Climate(place, land, weather, seed, day);
  life.climate = climate;
  Object.assign(w, { story, weather, climate, people, sky, say });
  story.on = (what, d) => say(what, d?.kind);
  p.on = (what, d) => {
    if (what === 'eat') story.ate(d); else if (what === 'call') story.called(); else if (what === 'breach') story.did('leap'); else if (what === 'slide' && land.height(p.x, p.z) < 0) story.did('slide');
    if (['eat', 'hurt', 'die', 'heal'].includes(what)) say('-', what, d?.s?.id, d?.why, d?.by?.s?.id && `by ${d.by.s.id}`);
  };
  people.on = (what, d) => { if (p.grace <= 0 && (what === 'harm' || what === 'ram' || (what === 'near' && !p.hero.flits))) p.lose({ harm: d, ram: 'boat', near: 'people' }[what]); if (what === 'litter') p.sick = 5; if (d?.say && !w.log.some((l) => l.endsWith(d.say))) say('*', d.say); };
  const taps = {};
  const input = { held: {}, took(k) { const v = taps[k]; taps[k] = false; return Boolean(v); } };
  w.press = (k) => { taps[k] = true; input.held[k] = true; };
  w.hold = (k, on = true) => { if (on && !input.held[k]) taps[k] = true; input.held[k] = on; };
  w.held = input.held;
  if (day > 2) people.spill(p);
  w.step = (dt, stick = { x: 0, y: 0 }) => {
    w.time += dt;
    view.frame += 1; // eslint-disable-line no-param-reassign
    w.hour = (w.hour + dt * story.pace(w.hour, sky.rise, sky.fall)) % 24;
    weather.update(dt, w.hour, sky.sun.y);
    sky.set(w.hour, weather.cloud);
    climate.update(dt, w.hour, sky);
    life.update(dt, w.time, w.hour, p);
    p.rain = weather.rain;
    p.update(dt, stick, input, 0, 1 - sky.day);
    climate.body(p, dt);
    people.update(dt, w.time, w.hour, p, life);
    if (taps.extra) { taps.extra = false; if (story.bed) { p.sleep(); story.done(); w.asleep = true; } else p.call(); }
    story.update(dt, sky.sun.y);
  };
  /** The stick that leads towards a spot; the camera of this world always looks along z. */
  w.to = (tx, tz, speed = 1) => { const a = Math.atan2(tx - p.x, tz - p.z); return { y: Math.cos(a) * speed, x: -Math.sin(a) * speed }; };
  w.away = (o) => Math.hypot(o.x - p.x, o.z - p.z);
  return w;
}
