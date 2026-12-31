// node tests/census.mjs [place|all] [animal|all] [seeds]   What the player has in view, and how often it is hunted: a simple player lives through a day, and every two seconds the picture is counted, without a screen.
// Add --json for the numbers alone, --careless for a player that never runs, hides or struggles. The same counts are held to a minimum in life.test.mjs.
import * as THREE from 'three';
import { pathToFileURL } from 'node:url';
import Follow from '../game/js/camera.js';
import PLACES from '../game/js/places.js';
import { struggle } from './players/common.js';
import { begin, open } from './stage.mjs';

const TALL = 1080; // pixels of the picture from top to bottom
const INSECTS = /dasher|darner|swallowtail|longwing|monarch|fritillary|firefly|lubber|grasshopper|spider|lovebug|pennant|pondhawk|bee|strider|beetle/;
const BIRDS = /heron|egret|ibis|spoonbill|stork|crane|pelican|gull|anhinga|gallinule|sanderling|eagle|osprey|vulture|kite|kingbird|owl|hawk|woodpecker|cormorant|duck|limpkin|jay|mockingbird|warbler|bobwhite|frigatebird|blackbird|grackle|martin/;
const sort = (id) => (INSECTS.test(id) ? 'insects' : BIRDS.test(id) ? 'birds' : 'others'); // eslint-disable-line no-nested-ternary
const sum = (list) => list.reduce((a, b) => a + b, 0);
const mid = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;
const top = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length * 0.9)] ?? 0;

/** Counts what is in view now: at least four pixels long, birds ten, not behind trees or tall grass, and in water only what the water lets through. */
export function count(w, camera) {
  const { life, view: { herd }, place } = w;
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  life.crowd.edge(frustum);
  const eye = camera.position;
  const under = eye.y < 0 && w.land.height(eye.x, eye.z) < 0;
  const seen = { insects: 0, birds: 0, fish: 0, others: 0, all: 0, kinds: new Set(), under };
  const point = new THREE.Vector3();
  const pixel = TALL / (2 * Math.tan((camera.fov * Math.PI) / 360));
  const look = (c, id, long) => {
    const d = Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z);
    if (!Number.isFinite(d)) throw new Error(`${id} is nowhere`);
    if ((long / d) * pixel < (BIRDS.test(id) ? 10 : 4) && !(/firefly/.test(id) && d < 25)) return; // a bird of a few pixels is a speck, but a firefly shines
    if (c.y < -0.6 && d > (place.water.clear ?? 3) * (under ? 1 : 0.6)) return;
    if (!frustum.containsPoint(point.set(c.x, c.y, c.z))) return;
    if (d > 6 && !c.air && c.y > -0.02 && life.crowd.hides(c.x, c.z, Math.max(0, c.y - 1))) return; // behind trees or tall grass
    seen[c.y < -0.02 && !BIRDS.test(id) ? 'fish' : sort(id)] += 1;
    seen.all += 1;
    seen.kinds.add(id);
  };
  life.all.forEach((c) => { const k = herd.kinds[c.s.id]; if (k) look(c, c.s.id, Math.max(...k.head.size) * c.size); });
  life.crowd?.each((c, id, long) => look(c, id, long));
  life.swarms?.all.forEach((s) => s.flies.forEach((f) => { if (f.alive) look(f, 'dasher', 0.03); }));
  return seen;
}

export async function live(view, animal, { seed = 5, day = 1, most = 420, every = 2, careless = false } = {}) {
  const { default: play } = await import(`./players/${animal}.js`);
  const w = begin(view, animal, { seed, day });
  w.careless = careless;
  const camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.05, 2600);
  const follow = new Follow(camera);
  follow.reset(w.p);
  const frames = [];
  const [heard] = [w.p.on];
  Object.assign(w, { warned: 0, hits: 0, grabs: 0, slips: 0, hunts: 0, danger: 0 });
  w.p.on = (what, d) => { if (what === 'warn') w.warned += 1; if (what === 'grab') w.grabs += 1; if (what === 'away') w.slips += 1; if (what === 'hurt' && d.why === 'eaten') w.hits += 1; heard(what, d); };
  let next = 0;
  let cost = 0;
  let n = 0;
  const after = new Set();
  while (w.time < most && w.p.alive && !w.asleep) {
    const t = performance.now();
    w.n = n;
    w.p.look = follow.view;
    w.step(1 / 30, struggle(w) ?? (w.p.state === 'free' && w.story.goal ? play(w) : undefined));
    cost += performance.now() - t;
    n += 1;
    follow.update(1 / 30, w.p, { turn: 0, tilt: 0 }, w.life);
    w.life.all.forEach((c) => { if (c.prey === w.p && !after.has(c)) { after.add(c); w.hunts += 1; } if (c.prey !== w.p) after.delete(c); });
    if (after.size) w.danger += 1 / 30;
    if (w.time > next) { next += every; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); frames.push({ ...count(w, camera), day: w.sky.day }); }
  }
  return { w, frames, cost: cost / n };
}

export function tell(frames) {
  const of = (list, k) => list.map((f) => f[k]);
  const [land, water] = [frames.filter((f) => !f.under), frames.filter((f) => f.under)];
  const share = (list, k) => (list.length ? Math.round((100 * list.filter((f) => f[k] > 0).length) / list.length) : 0);
  return { land: land.length, all: mid(of(land, 'all')), insects: mid(of(land, 'insects')), withInsects: share(land, 'insects'), birds: mid(of(land, 'birds')), mostBirds: top(of(land, 'birds')), others: mid(of(land, 'others')), mostOthers: top(of(land, 'others')), withBirds: share(land, 'birds'), water: water.length, fish: mid(of(water, 'fish')), least: water.length ? Math.min(...of(water, 'fish')) : 0, kinds: Math.round(sum(frames.map((f) => f.kinds.size)) / frames.length) };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [where = 'all', who = 'all', seeds = '1'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  for (const id of where === 'all' ? Object.keys(PLACES) : where.split(',')) {
    const view = await open(id); // eslint-disable-line no-await-in-loop
    for (const animal of PLACES[id].animals.filter((a) => who === 'all' || who.split(',').includes(a))) {
      for (let s = 1; s <= Number(seeds); s += 1) {
        const { w, frames, cost } = await live(view, animal, { seed: s * 5, careless: process.argv.includes('--careless'), most: process.argv.includes('--careless') ? 130 : 420 }); // eslint-disable-line no-await-in-loop
        const t = tell(frames);
        if (process.argv.includes('--json')) console.log(JSON.stringify({ place: id, animal, seed: s, ...t, hunts: w.hunts, hits: w.hits, danger: Math.round(w.danger), time: Math.round(w.time), alive: w.p.alive }));
        else console.log(`${id.padEnd(11)}${animal.padEnd(27)} land: ${String(t.all).padStart(4)} in view, insects ${String(t.insects).padStart(3)} (in ${t.withInsects}% of pictures), birds ${String(t.birds).padStart(3)} (${t.withBirds}%, a tenth of the time over ${t.mostBirds}), bigger animals ${t.others} (${t.mostOthers}) | under water: ${t.water ? `${t.fish} (least ${t.least})` : '-'} | ${t.kinds} kinds | ${w.hunts} hunts, ${w.danger.toFixed(0)} s hunted, ${w.grabs} grabs, ${w.hits} wounds, ${w.slips} slips, ${w.p.alive ? 'alive' : `dead: ${w.p.end.why}`} after ${w.time.toFixed(0)} s | ${cost.toFixed(2)} ms a step`);
      }
    }
  }
}
