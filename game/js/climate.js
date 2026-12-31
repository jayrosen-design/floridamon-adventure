// The air and the water of a place through the day, and what they do to the body of the animal you are. What the wild animals do about it stands in moods.js.
// All in degrees Celsius; only words() and the tips speak Fahrenheit. README.md tells which numbers were measured.
import { mood } from './moods.js';
import { clamp, damp, lerp, random, smooth } from './util.js';

// A usual day late in May. dew: the dew point. peak: the warmest hour, earlier where a breeze comes in from the sea. water: its mean and half its daily swing at the surface. oxygen: in the water just after dawn and late in the afternoon (mg/L).
const PLACES = {
  everglades: { low: 19.7, high: 31.9, dew: 21, peak: 15, water: [28.3, 3], oxygen: [1.8, 6.5] },
  paynes: { low: 17.2, high: 31.6, dew: 18.8, peak: 15.5, water: [27.5, 3], oxygen: [1.8, 6.5] },
  canaveral: { low: 19.7, high: 30.2, dew: 20.5, peak: 13.5, breeze: 0.2, water: [26.6, 1], oxygen: [4, 7], sea: { water: [25, 0.3], oxygen: [6, 7] } },
  reef: { low: 24.7, high: 29.9, dew: 23, peak: 14, breeze: 0.1, water: [27.4, 0.4], oxygen: [5.5, 6.5] },
  spring: { low: 18.3, high: 32.2, dew: 19, peak: 15.5, water: [23.4, 0], oxygen: [2.5, 2.5] },
  cypress: { low: 19.4, high: 33.3, dew: 20.2, peak: 15, water: [27.4, 1.3], oxygen: [1.2, 3.5] },
  scrub: { low: 19.4, high: 32.2, dew: 19.1, peak: 15.5, water: [28, 3], oxygen: [2, 6] },
  pineland: { low: 18.6, high: 30.2, dew: 20, peak: 15, water: [27, 2.5], oxygen: [2, 6] },
  keys: { low: 24.9, high: 30.8, dew: 22.3, peak: 14, breeze: 0.1, water: [28.5, 1.8], oxygen: [2.5, 6] },
  mangrove: { low: 21.1, high: 31.3, dew: 20.8, peak: 13.5, breeze: 0.15, water: [28.2, 1.2], oxygen: [3, 6] },
  campus: { low: 17.7, high: 31.3, dew: 18.8, peak: 15.5, water: [27.5, 2.5], oxygen: [2, 6.5] },
  marsh: { low: 19.5, high: 29.4, dew: 20.8, peak: 14, breeze: 0.15, water: [26.6, 1.8], oxygen: [3, 6.5], sea: { water: [26.6, 0.6], oxygen: [5, 7] } },
};

// What kind of day it is, as steps from the usual one. odds: how much likelier each kind of weather becomes.
const DAYS = {
  usual: { low: 0, high: 0, dew: 0 },
  hot: { low: 2, high: 4.5, dew: 1.5, odds: { cloudy: 0.6, rain: 0.5, storm: 0.6 }, news: 'A hot spell. Keep to the shade or the water at midday.' },
  dry: { low: -1, high: 1.5, dew: -6, odds: { mist: 0, rain: 0, storm: 0 }, news: 'A dry spell. No rain today, and the air is dry.' },
  breezy: { low: -2.5, high: -3.5, dew: -3, wind: 0.25, odds: { mist: 0.3, storm: 0.3 }, news: 'A fresh breeze today. It is cooler than usual.' },
};

// The bodies. pace: seconds until a body has gone most of the way (a day lasts minutes). cool, warm, wet: what helps; night: against the cold after five o'clock. thirst: the words for one that has to drink.
// Warm-blooded: it feels fine up to ease and is overheated at full. Cold-blooded: best is where it moves well, slow where it hardly moves, worst where it dies; sun and fly are what the sun and its own flight muscles add.
export const BODIES = {
  american_alligator: { best: [28, 35], slow: 16, worst: 39.5, sun: 9, pace: 60, cool: 'Slide into the water.', warm: 'Lie in the sun.', night: 'At night the water is warmer than the air.' },
  great_blue_heron: { ease: 34, full: 51, pace: 30, cool: 'Stand in the water or in the shade, and rest.' },
  sandhill_crane: { ease: 35, full: 52, pace: 30, cool: 'Stand in the water or in the shade, and rest.' },
  pig_frog: { best: [20, 33], slow: 10, worst: 39, sun: 4, pace: 14, dries: 0.0065, cool: 'Jump into the water.', warm: 'Stay in the water. It is warmer.', wet: 'A frog drinks through its skin. Get into the water.' },
  palamedes_swallowtail: { best: [28, 41], slow: 20, worst: 47, sun: 10, fly: 3, pace: 4, cool: 'Sit down in the shade.', warm: 'Open your wings in the sun. A cold butterfly flies badly.', night: 'The sun is going. Look for a place to sleep.' },
  north_american_river_otter: { ease: 33, full: 49, pace: 28, cool: 'Go for a swim.' },
  bottlenose_dolphin: { ease: 31, full: 37, pace: 60, cold: 9, cool: 'Dive. Deep water is cooler.', warm: 'Swim to warmer water.' },
  florida_scrub_jay: { ease: 34, full: 51, pace: 20, cool: 'Rest deep in the oaks. There is shade.' },
  florida_panther: { ease: 32, full: 48, pace: 40, cool: 'Lie down in the shade.' },
  american_bison: { ease: 31, full: 45, pace: 55, cool: 'Go into the shade or into the water, or roll in mud.' },
  florida_black_bear: { ease: 31, full: 47, pace: 45, cool: 'Lie down in the shade, or take a bath.' },
  loggerhead_sea_turtle: { best: [20, 31], slow: 9, worst: 36, sun: 5, pace: 60, cool: 'Dive. Deep water is cooler.', warm: 'Swim to warmer water.' },
  florida_manatee: { ease: 32, full: 38, pace: 60, cold: 20, cool: 'Dive. Deep water is cooler.', warm: 'Swim to a spring. It is warm all year.' },
  common_green_darner: { best: [22, 41], slow: 12, worst: 47, sun: 10, fly: 6, pace: 4, cool: 'Sit down on a stem in the shade.', warm: 'Sit in the sun and shiver.', night: 'The sun is going. Look for a place to sleep.' },
  caribbean_reef_octopus: { best: [20, 29.6], slow: 12, worst: 33, sun: 0, pace: 40, cool: 'Go deeper. There the water is cooler.', warm: 'Stay in your den.' },
  great_hammerhead: { best: [20, 31], slow: 12, worst: 35, sun: 0, pace: 60, cool: 'Dive. Deep water is cooler.', warm: 'Swim to warmer water.' },
  key_deer: { ease: 32, full: 49, pace: 35, thirst: ['Thirsty', 'Very thirsty', 'You are thirsty.'], cool: 'Rest in the shade.', wet: 'Find a hole with water and taste it.' }, // heroes/deer_water.js
  marsh_rabbit: { ease: 31, full: 46, pace: 22, cool: 'Sit still in the shade, or go into the water.' },
  osprey: { ease: 33.5, full: 53, pace: 30, cool: 'Glide high up, or rest with open wings.' },
  sand_fiddler_crab: { best: [18, 36], slow: 9, worst: 42, sun: 7, pace: 9, dries: 0.006, cool: 'Go down into your hole, or to the water.', warm: 'Stay in the sun.', wet: 'You breathe with gills, and they must stay wet. Go to the damp sand near the water, or deep into your hole.', night: 'It is warmer in your hole.' },
  gopher_tortoise: { best: [26, 35], slow: 13, worst: 40.5, sun: 15, pace: 50, cool: 'Go down into a burrow, or lie in the shade.', warm: 'Lie in the sun.', night: 'It is warmer in your burrow.' },
  barred_owl: { ease: 32, full: 49, pace: 28, cool: 'Sit still in the shade.' },
  eastern_indigo_snake: { best: [26, 34], slow: 12, worst: 40, sun: 11, pace: 55, cool: 'Go down into a burrow, or lie in the shade.', warm: 'Lie in the sun.', night: 'It is warmer in a burrow.' },
  mexican_free_tailed_bat: { ease: 34, full: 52, pace: 16, cool: 'Fly up. The air is cooler there.' },
};
const SIGNS = { hot: ['Getting hot', 'Too hot'], cold: ['Getting cold', 'Too cold'], dry: ['Skin is drying', 'Skin too dry'] };
const SAYS = { hot: 'You are too hot.', cold: 'You are too cold.', dry: 'Your skin is drying out.' };
const HELP = { hot: 'cool', cold: 'warm', dry: 'wet' };
export const HARM = { hot: 'heat', cold: 'cold', dry: 'dry' };
const BURROW = 25; // it hardly changes down there

const fahrenheit = (c) => Math.round(c * 1.8 + 32);
/** Does this animal live down in the water? */
const under = (p) => p.s.like[1] < -0.5;
/** Most water vapour that air can hold (hPa). */
const steam = (t) => 6.112 * Math.exp((17.62 * t) / (243.12 + t));
export const humidity = (air, dew) => clamp(steam(dew) / steam(air)) * 100;

/** How hot the air feels: the heat index of the National Weather Service, for shade and light wind. */
export function feels(air, rh) {
  const t = air * 1.8 + 32;
  const plain = 0.5 * (t + 61 + (t - 68) * 1.2 + rh * 0.094);
  let f = (plain + t) / 2;
  if (f >= 80) {
    f = -42.379 + 2.04901523 * t + 10.14333127 * rh - 0.22475541 * t * rh - 0.00683783 * t * t - 0.05481717 * rh * rh + 0.00122874 * t * t * rh + 0.00085282 * t * rh * rh - 0.00000199 * t * t * rh * rh;
    if (rh < 13 && t < 112) f -= ((13 - rh) / 4) * Math.sqrt(Math.max(0, 17 - Math.abs(t - 95)) / 17);
    if (rh > 85 && t < 87) f += ((rh - 85) / 10) * ((87 - t) / 5);
  }
  return (f - 32) / 1.8;
}

/** 0 at its lowest hour, up like a sine to 1 at its highest, and slowly down through the night. */
function wave(hour, from, to) {
  const t = (hour - from + 24) % 24;
  const up = to - from;
  return t < up ? Math.sin((Math.PI / 2) * (t / up)) : ((1 + Math.cos((Math.PI * (t - up)) / (24 - up))) / 2) ** 1.8;
}

/** The body of a player at the start of a day. */
export const fresh = () => ({ hot: 0, cold: 0, dry: 0, wet: 0, strain: 0, vigor: 1, core: null, sign: null });

export default class Climate {
  constructor(place, land, weather, seed, day = 1) {
    Object.assign(this, { place, land, weather, usual: PLACES[place.id], push: { heat: 0, damp: 0 }, drop: 0, time: 0, moods: {}, said: {} });
    this.rnd = random(seed * 41 + place.seed + day * 101); // its own, so that everything else falls as before
    const roll = this.rnd();
    this.turn(day === 1 || roll < 0.4 ? 'usual' : roll < 0.65 ? 'hot' : roll < 0.82 ? 'dry' : 'breezy'); // eslint-disable-line no-nested-ternary
  }

  turn(kind) { this.kind = kind; this.day = DAYS[kind]; this.weather.odds = this.day.odds; }

  /** For the caretaker: heat warms the air, damp raises the dew point (both in degrees, minus for less), kind sets the day: usual, hot, dry or breezy. */
  force({ heat, damp: moist, kind }) {
    this.push = { heat: heat ?? this.push.heat, damp: moist ?? this.push.damp };
    if (kind) this.turn(kind);
  }

  update(dt, hour, sky) {
    const { usual, day, push, weather: { cloud, rain, wet, mist, wind } } = this;
    this.time += dt;
    const gone = this.hour === undefined ? 24 : Math.min(1, (hour - this.hour + 24) % 24); // hours since the last step
    this.hour = hour;
    const light = smooth(0, 0.4, sky.sun.y);
    const dew = usual.dew + day.dew + push.damp + rain + 0.6 * wet;
    const dry = lerp(usual.low + day.low, usual.high + day.high, wave(hour, sky.rise, usual.peak)) + push.heat;
    // rain cools the air most of the way down to what a wet thermometer shows, clouds keep out the sun and at night the cold
    const want = -0.7 * rain * Math.max(1.5, dry - dew) - (2.5 * smooth(0.2, 0.9, cloud) * (1 - rain) + 1.2 * wet) * light + cloud * (1 - light);
    this.drop = damp(this.drop, want, want < this.drop ? 7 : 1.4, gone);
    this.air = dry + this.drop;
    this.dew = Math.min(dew, this.air - 1.5 + 1.3 * clamp(mist * 80 + rain));
    this.rh = humidity(this.air, this.dew);
    this.light = light;
    const open = 1 - 0.85 * smooth(0.25, 0.95, cloud);
    this.beam = light * open; // how much sun falls on a body, and on flat ground, which a low sun hardly warms
    this.bake = clamp(sky.sun.y * 1.15) * open;
    this.wind = wind * 10; // metres per second
    this.sand = this.ground(this.air, 1, 0);
    // most fish of still water come up for air when little oxygen is left, on warm mornings above all
    this.gasps = usual.oxygen[0] < 2.3 && this.oxygen(0) < 2.3;
    // for the picture: dew in the grass, damp air that turns blue with distance, and heat that shimmers over sand
    this.weather.dewy = 0.16 * smooth(88, 94, this.rh) * smooth(0.55, 0.1, wind) * (1 - smooth(8, 9.5, hour) * smooth(20, 18, hour));
    this.weather.haze = 0.0012 * smooth(55, 95, this.rh);
    this.shimmer = smooth(40, 56, this.sand);
    this.weather.more = (day.wind ?? 0) + (usual.breeze ?? 0) * smooth(10, 13, hour) * smooth(20, 17, hour);
  }

  /** Which water lies at a spot: the ocean east of the dune is another one than the lagoon behind it. */
  basin(x) { return this.usual.sea && x > this.place.dune ? this.usual.sea : this.usual; }

  /** How warm it is at a depth. Water that swings little also takes little from the kind of day. */
  water(x, depth = 0) {
    const { day, push, hour } = this;
    const [mean, swing] = this.basin(x).water;
    const slow = clamp(swing) * ((day.low + day.high) * 0.25 + push.heat * 0.5);
    return mean + slow + swing * (2 * wave(hour, 7.2, 16.5) - 1) * Math.exp(-depth / 0.8);
  }

  oxygen(x) {
    const water = this.basin(x);
    const [dawn, late] = water.oxygen;
    return lerp(dawn, late, wave(this.hour, 6.8, 17)) * (1 - 0.04 * (this.water(x) - water.water[0])) + clamp(this.weather.wind - 0.3) * 1.5;
  }

  /** Dry sand in the sun gets about 25 degrees warmer than the air, a place with plants only a little. */
  ground(air, bare, shade) { return air + this.bake * (6 + 19 * bare) * (1 - 0.9 * this.weather.wet) * (1 - 0.9 * shade); }

  /** The small climate at a spot. tall: how high above y the body reaches. */
  at(x, y, z, tall = 0.3) {
    const { land, place, light } = this;
    const h = land.height(x, z);
    const up = Math.max(0, y - Math.max(h, 0));
    if (y < h - Math.min(0.6, tall * 6)) return { air: BURROW, rh: 92, sun: 0, shade: 1, ground: BURROW, wind: 0, water: null, up: 0 };
    const trees = land.vegAt(x, z) > up + tall + 1 ? Math.max(0.75, land.coverAt(x, z, 3)) : land.coverAt(x, z, 3) * (up < 2 ? 1 : 0);
    const grass = place.grass && place.grass.tall * 0.62 > up + tall ? 0.6 * land.coverAt(x, z, 0) : 0;
    const shade = Math.max(trees, grass);
    const air = this.air - 3 * trees * light + trees * (1 - light); // forests are cooler by day and milder at night
    return { air, rh: humidity(air, this.dew), shade, sun: this.beam * (1 - 0.95 * shade), up, ground: this.ground(air, h > 0 ? land.coverAt(x, z, 2) : 0, shade), wind: this.wind * (1 - 0.6 * trees) * lerp(0.5, 1.3, clamp(up / 8)), water: h < 0 ? this.water(x, Math.max(0, -y)) : null };
  }

  // ---- the body of the player ----
  /** Warms, cools and dries p.body. hot, cold, dry: 0 is fine, 1 is as bad as it gets. */
  body(p, dt) {
    if (!p.alive) return;
    const b = BODIES[p.id];
    const { body } = p;
    const tall = p.hero.look;
    const here = this.at(p.x, p.y, p.z, tall);
    if (p.perch?.deep) here.sun *= 0.2;
    this.here = here;
    // how much of it is under water, and how hard it works
    let share = 0;
    if (p.h < 0 && !p.air && !p.perch) share = under(p) || p.under ? 1 : p.pad ? 0.3 : p.swims ? 0.75 : clamp(-p.h / tall); // eslint-disable-line no-nested-ternary
    const work = p.run > 0 ? 1 : p.air ? 0.45 : 0.35 * clamp(p.v / (p.swims ? p.hero.water : p.hero.land)); // eslint-disable-line no-nested-ternary
    body.wet = clamp(body.wet + dt * (share > 0.3 || p.rain > 0.3 ? 0.5 : -0.02));
    const near = Math.exp(-(here.up + tall * 0.5) / 0.35) * (here.ground - here.air); // hot ground under a small animal
    const go = (name, to, rate) => { body[name] = damp(body[name], to, rate / b.pace, dt); };
    if (b.best) {
      body.core ??= Math.min(here.air, this.water(p.x)); // as cool as the night
      let sun = b.sun * here.sun + 0.12 * near;
      if (b.fly) sun = p.air ? 0.4 * sun + b.fly * clamp((38 - here.air) / 15) : sun * (body.hot > 0 ? 0.5 : 1); // the wind of flight cools, and on its perch it closes the wings or points its tail at the sun
      if (b.dries) sun -= 6 * (1 - body.dry) * (1 - here.rh / 100); // wet skin cools
      go('core', lerp(here.air + sun, here.water ?? 0, share), share > 0.5 ? 1.5 : 1);
      body.hot = smooth(b.best[1], b.worst, body.core);
      body.cold = 1 - smooth(b.slow, b.best[0], body.core);
    } else {
      const wind = Math.min(4, 0.5 * here.wind) * clamp((38 - here.air) / 8);
      const dry = feels(here.air, here.rh) + 8.3 * here.sun + 0.1 * near + 6 * work - wind - (p.still > 2 ? 2 : 0) - 8 * body.wet * (1 - here.rh / 100);
      const load = clamp((lerp(dry, (here.water ?? 0) - 3 + 3 * work, share) - b.ease) / (b.full - b.ease));
      go('hot', load, load > body.hot ? 1 : 2.5); // it cools faster than it heats up
      if (b.cold) go('cold', clamp((b.cold - here.water) / 5), 1);
      body.core = 38 + 4 * body.hot;
    }
    // the skin of a frog is always open: dry air drinks from it, and on a damp night it takes up dew. Sitting with its legs tucked in, it loses only a third
    if (b.dries) {
      const thirst = b.dries * ((steam(here.air) / 10) * (1 - here.rh / 100) - 0.8) * (1 + here.sun);
      body.dry = clamp(body.dry + dt * (share > 0.2 || p.rain > 0.2 ? -0.2 : thirst * (p.still > 2 ? 0.33 : 1)));
    }
    this.tell(p, b, dt);
  }

  /** What the body says, and what it costs: first a sign, then slower legs, and only much later a heart. */
  tell(p, b, dt) {
    const { body } = p;
    const kind = ['hot', 'cold', 'dry'].reduce((a, k) => (body[k] > body[a] ? k : a));
    const much = body[kind];
    body.vigor = 1 - 0.35 * smooth(0.45, 1, much);
    const was = body.sign?.kind === kind ? body.sign.level : 0;
    const level = much > (was > 1 ? 0.65 : 0.75) ? 2 : much > (was ? 0.35 : 0.45) ? 1 : 0; // eslint-disable-line no-nested-ternary
    if (level !== (body.sign?.level ?? 0) || (level && kind !== body.sign.kind)) {
      const help = (kind === 'cold' && (this.hour > 17 || this.hour < 5) && b.night) || b[HELP[kind]];
      const words = (kind === 'dry' && b.thirst) || [...SIGNS[kind], SAYS[kind]];
      body.sign = level ? { kind, level, text: words[level - 1], tip: `${words[2]} ${help}` } : null;
      if (level > was && !(this.said[kind + level] > this.time)) { this.said[kind + level] = this.time + 80; p.on('feels', body.sign); }
    }
    const harms = kind !== 'cold' || b.cold; // cold only makes a cold-blooded animal slow
    body.strain = much > 0.95 && harms && p.state !== 'sleep' ? body.strain + dt : Math.max(0, body.strain - 2 * dt);
    if (body.strain > 20) { body.strain = 0; p.lose(HARM[kind]); }
  }

  /** How well the sun warms a body here: about 1 on a clear morning, a third of that without any sun. */
  warmth(p) { return 0.35 + this.at(p.x, p.y, p.z, p.hero.look).sun * 0.75; }

  /** What the thermometer by the clock says. A visitor in free roam has no body and no kind (p.s is null). */
  words(p) {
    const here = p.s ? this.here : this.at(p.x, p.y, p.z);
    if (!here) return ['', ''];
    if (here.water !== null && (p.s ? under(p) : p.y < 0)) return [`Water ${fahrenheit(here.water)}°F`, `Air ${fahrenheit(this.air)}°F`];
    const [air, felt] = [fahrenheit(here.air), fahrenheit(feels(here.air, here.rh))];
    return [`${air}°F${felt > air + 1 ? `, feels\u00a0like\u00a0${felt}°F` : ''}`, `Humidity ${Math.round(here.rh)}%`];
  }

  // ---- for the wild animals ----
  /** Do turtles lie in the sun now? */
  get basks() { return this.beam > 0.25 && this.air + 10 * this.beam < 43; }

  /** Fireflies and crickets are quicker on a warm night: 1 at 24 degrees. */
  get quick() { return clamp((this.air * 1.8 - 8) / 35.2, 0.3, 1.6); }

  /** What the weather makes a kind of animal do, looked up every few seconds. */
  mood(s) {
    const m = this.moods[s.id];
    if (m && m.until > this.time) return m;
    this.moods[s.id] = Object.assign(mood(this, s) ?? { much: 0 }, { until: this.time + 3 });
    return this.moods[s.id];
  }
}
