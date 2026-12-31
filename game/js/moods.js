// What the wild animals do about the heat, the cold and the damp. Hunger, danger and sleep come first: this only fills the time that is left.
// At noon deer lie in the shade, an alligator slides into the water, snakes and tortoises go down a burrow. On a cool morning it suns itself, and a butterfly waits until it is warm enough to fly.
import { clamp, smooth } from './util.js';

const TORTOISE = [21, 32]; // it leaves its burrow when the air is between these
const LIZARDS = ['florida_scrub_lizard', 'green_anole', 'eastern_indigo_snake', 'florida_cottonmouth', 'eastern_diamondback_rattlesnake', 'florida_box_turtle', 'burmese_python', 'brown_anole', 'green_iguana'];
const BEASTS = ['white_tailed_deer', 'key_deer', 'american_bison', 'florida_cracker_horse', 'florida_black_bear', 'florida_panther', 'raccoon', 'bobcat', 'gray_fox', 'marsh_rabbit', 'eastern_cottontail', 'shermans_fox_squirrel'];
const BIRDS = ['anhinga', 'purple_gallinule', 'northern_bobwhite', 'wood_duck', 'sanderling', 'double_crested_cormorant'];

/** What a kind of animal does now: way is one of WAYS below, much how often it does so instead of its usual things (0 to 1), still how much longer it sits. */
export function mood(climate, s) {
  const { air, beam, rh, sand, light } = climate;
  const { id, kind } = s;
  if (kind === 'fish' || (kind !== 'flit' && s.like[1] < -0.2)) return null; // the water keeps them cool
  const thorax = air + 10 * beam; // a small dark body in the sun
  if (s.glows) return air < 18 || rh < 60 ? { way: 'perch', much: 0.8, still: 2 } : null;
  if (kind === 'flit') { const over = /blue_dasher|darner|pennant|pondhawk/.test(id) ? 21 : 24; return thorax < over ? { way: 'perch', much: 0.9, still: 3 } : thorax > 46 ? { way: 'perch', much: 0.6, still: 1.5 } : null; } // eslint-disable-line no-nested-ternary
  if (/alligator|crocodile/.test(id)) return air > 31 && beam > 0.5 ? { way: 'water', much: 0.8 } : air < 28 && beam > 0.45 && climate.hour < 12.5 ? { way: 'bask', much: 0.6 } : null; // eslint-disable-line no-nested-ternary
  if (/frog/.test(id)) return rh < 65 ? { way: 'water', much: 0.7 } : air > 20 && rh > 68 && light < 0.1 ? { way: 'hop', much: 0.8 * smooth(60, 90, rh) } : null; // eslint-disable-line no-nested-ternary
  if (LIZARDS.includes(id)) return sand > 46 ? { way: 'shade', much: 0.8 } : air < 20 && beam > 0.4 ? { way: 'bask', much: 0.7 } : null; // eslint-disable-line no-nested-ternary
  const hot = beam * (BEASTS.includes(id) ? smooth(27, 35, air) : kind === 'bird' || BIRDS.includes(id) ? smooth(28, 37, air) : 0); // eslint-disable-line no-nested-ternary
  return hot > 0.1 ? { way: 'shade', much: 0.9 * hot, still: 1 + 2 * hot } : null;
}

/** Stays down its burrow? */
export const hides = (climate, s) => (s.id === 'gopher_tortoise' && (climate.air < TORTOISE[0] || climate.air > TORTOISE[1])) || (/snake|lizard/.test(s.id) && climate.sand > 59);

const rest = (c, seconds) => Object.assign(c, { state: 'idle', goal: null, t: seconds });
const walk = (c, to, seconds = 16) => { if (to) Object.assign(c, { state: 'go', goal: to, t: seconds }); return Boolean(to); };

/** Each way moves one animal towards what helps it, or lets it rest there. False when there is nothing of the kind near. */
const WAYS = {
  shade(life, c, rnd) {
    const { climate, land } = life;
    if (climate.at(c.x, c.y, c.z).shade > 0.5) return rest(c, rnd.range(6, 18));
    const [lo, hi] = c.s.like;
    const at = land.find(rnd, c.x, c.z, 1, 32, (h, x, z) => h >= lo && h <= hi && climate.at(x, h, z).shade > 0.5 && !land.clearOf({ x, z }, 0.3), 24);
    return walk(c, at) || rest(c, rnd.range(4, 9)); // no tree near: it stands still
  },
  water(life, c, rnd) {
    const deep = c.s.like[0] > -0.6 ? -0.05 : -0.42; // a frog needs only a puddle
    if (c.h < deep) return rest(c, rnd.range(5, 14));
    return walk(c, life.land.find(rnd, c.x, c.z, 1, 25, (h) => h < deep - 0.04 && h > c.s.like[0], 24));
  },
  /** Out on the bank, in the sun. */
  bask(life, c, rnd) {
    const { climate, land } = life;
    const [lo, hi] = [Math.max(0.02, c.s.like[0]), Math.max(c.s.like[1], Math.min(0.6, c.s.zone[1]))];
    if (c.h > 0 && climate.at(c.x, c.y, c.z).shade < 0.4) return rest(c, rnd.range(15, 40));
    const at = [7, 14, 28].reduce((near, far) => near ?? land.find(rnd, c.x, c.z, 1, far, (h, x, z) => h >= lo && h <= hi && climate.at(x, h, z).shade < 0.4, 24), null); // the nearest bank
    return walk(c, at, 40);
  },
  /** An insect stays on its leaf. */
  perch(life, c, rnd) {
    if (c.sat) { c.rest = rnd.range(5, 14); return true; } // eslint-disable-line no-param-reassign
    const [x, z] = [c.x + rnd.range(-1.5, 1.5), c.z + rnd.range(-1.5, 1.5)];
    const [h, leaf] = [life.land.height(x, z), life.leafAt(x, z)];
    if (h < 0 && leaf < 0.05) return false; // nothing but water
    c.sat = true; // eslint-disable-line no-param-reassign
    return walk(c, { x, y: Math.max(h, 0) + leaf + 0.02, z, h, bloom: true }, 6);
  },
  hop(life, c, rnd) { return walk(c, life.land.find(rnd, c.x, c.z, 0.6, 4, (h) => h >= c.s.like[0] && h <= c.s.like[1], 12), 5); },
};

/** Called for an animal that has nothing else to do. True: the weather has decided. */
export function weathers(life, c) {
  const { climate } = life;
  const m = climate.mood(c.s);
  if (m.way && c.rest > 0) return true; // an insect on its leaf
  if (!m.way || climate.rnd() > clamp(m.much)) { if (c.sat) c.sat = false; return false; } // eslint-disable-line no-param-reassign
  return Boolean(WAYS[m.way](life, c, climate.rnd));
}
