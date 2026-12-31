// The hunt: whoever is somebody's food is looked for, stalked and rushed at, again and again, by the animals that really eat it.
// A hunter goes through these steps (c.hunts): search: it walks about and looks, and c.eye fills from 0 to 1 while it can make us out. stalk: it knows where we are and comes closer, slowly. set: it holds still for a moment. rush: all it has, for a few seconds. grip: its jaws are closed. lost: it looks where it saw us last. Then it leaves.
// Whoever keeps still, goes under or slips into thick plants fades from its eye. Whoever turns sharply makes it shoot past.
import { SPECIES } from './species.js';
import { around, clamp, damp } from './util.js';

const awake = ([from, to], hour) => (from < to ? hour >= from && hour <= to : hour >= from || hour <= to);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** How hard the days are. often, fast, eye: how often hunters come, how quick they are and how well they see. hold: seconds to get out of their jaws. need: how fast food is burnt. meals: how many more or fewer it takes. */
export const NERVE = { calm: { often: 0.4, fast: 0.85, eye: 0.7, hold: 3.4, need: 1, meals: 1 }, wild: { often: 1, fast: 1, eye: 1, hold: 2.6, need: 1.6, meals: 1.35 }, fierce: { often: 1.7, fast: 1.12, eye: 1.35, hold: 2, need: 2.1, meals: 1.7 } };

/** from: how far off it comes into the picture, rush: from how near it breaks cover, last: seconds that it can keep up, tries: how often it strikes before it gives up, lurks: it lies in wait, so keeping still is no help close by. */
const HOW = {
  american_alligator: { from: [13, 21], rush: 6.5, last: 3.4, tries: 2, lurks: true },
  american_crocodile: { from: [13, 21], rush: 6.5, last: 3.4, tries: 2, lurks: true },
  bull_shark: { from: [24, 32], rush: 13, last: 7, tries: 3 },
  florida_panther: { from: [22, 32], rush: 13, last: 6, tries: 2 },
  bobcat: { from: [18, 26], rush: 9, last: 5, tries: 2 },
  gray_fox: { from: [18, 26], rush: 8, last: 5, tries: 2 },
  coyote: { from: [20, 30], rush: 10, last: 5, tries: 2 },
  raccoon: { from: [10, 16], rush: 3.5, last: 3.5, tries: 2 },
  north_american_river_otter: { from: [12, 18], rush: 4.5, last: 4, tries: 2 },
  burmese_python: { from: [8, 12], rush: 2.2, last: 2.4, tries: 1, lurks: true },
  florida_cottonmouth: { from: [5, 8], rush: 1.5, last: 2.2, tries: 2 },
  eastern_diamondback_rattlesnake: { from: [6, 9], rush: 1.4, last: 1.6, tries: 1 },
  wader: { from: [8, 13], rush: 1.9, last: 2.6, tries: 3 },
  small: { from: [2, 4], rush: 0.7, last: 1.6, tries: 1 },
  other: { from: [14, 22], rush: 5, last: 4, tries: 2 },
};
const how = (s) => HOW[s.id] ?? (s.kind === 'bird' ? HOW.wader : s.sight < 3 ? HOW.small : HOW.other); // eslint-disable-line no-nested-ternary

export default class Hunt {
  constructor(life) {
    Object.assign(this, { life, rnd: life.rnd, level: NERVE.wild, by: null, danger: 0, near: 0, wait: 15, last: null, day: 1 });
  }

  /** Seconds until the next one comes. Later days are harder. */
  rest(player) { return (this.rnd.range(8, 17) * (player.hero?.hunted ?? 1)) / (this.level.often * (1 + 0.12 * Math.min(this.day - 1, 5))); }

  /** Everyone who may come for this animal now. */
  hunters(player) {
    const { life } = this;
    const rival = player.hero?.rival;
    return life.all.filter((c) => (c.s.eats.has(player.id) || c.s.id === rival) && c.alive && !c.keep && !c.young && !c.follow && !c.lead?.follow && c.state !== 'strike' && c.state !== 'dive' && (!c.s.day || c.s.id === rival || awake(c.s.day, life.hour)));
  }

  /** Is a spot out of the picture, or behind trees? */
  unseen(player, x, z) { return Math.abs(around(player.look ?? player.yaw, Math.atan2(x - player.x, z - player.z))) > 0.85 || this.life.crowd.hides(x, z, 0.5); }

  /** The next one sets out. */
  send(player) {
    const { life, rnd } = this;
    this.wait = 5; // tries again soon if nobody can come
    const all = this.hunters(player);
    const up = all.filter((c) => c.s.kind === 'soar' && c.air);
    const twig = all.filter((c) => c.s.kind === 'hawk' && !c.air);
    const off = player.hero.flies && (player.air || player.perch); // up there only birds can get us
    const walk = off ? [] : all.filter((c) => !['soar', 'hawk'].includes(c.s.kind) && !c.air && !c.spot && !c.s.way?.think && life.canReach(c, player));
    const perched = all.filter((c) => c.spot && !c.air && c.s.kind === 'bird'); // an owl or a hawk on a branch
    const sorts = [[walk, 1], [perched, player.under || player.air ? 0 : 0.7], [up, (player.seen > 0.45 || (player.perch && !player.perch.deep)) && !player.under && !player.air ? 0.7 : 0], [twig, 1]].filter(([l, k]) => l.length && k > 0);
    if (!sorts.length) { if (!off) this.bring(player); return; }
    let roll = rnd() * sorts.reduce((a, [, k]) => a + k, 0);
    const [list] = sorts.find(([, k]) => { roll -= k; return roll <= 0; }) ?? sorts[0];
    const other = list.filter((c) => c.s.id !== this.last); // not always the same kind
    const c = rnd.pick(other.length ? other : list);
    this.last = c.s.id;
    if (c.s.kind === 'soar') { this.wait = this.rest(player); Object.assign(c, { state: 'dive', prey: player, t: 2, aim: null }); player.warn(c); return; }
    if (c.s.kind === 'hawk') { this.wait = this.rest(player); Object.assign(c, { home: life.twig(player.x, player.z).home, air: true, state: 'go', prey: null, food: 0.5 }); return; }
    if (c.spot) { this.wait = this.rest(player); const at = life.land.find(rnd, player.x, player.z, 1, 5, () => true, 4) ?? player; Object.assign(c, { goal: { x: at.x, z: at.z }, food: 0.25, t: 25 }); return; }
    this.place(c, player);
    this.take(c, 'search', player);
  }

  /** One that is too far away or already in the picture comes in from where nobody looks. */
  place(c, player) {
    const { life, rnd } = this;
    const { from: [near, far] } = how(c.s);
    const d = flat(c, player);
    if (d < far * 1.15 && d > near * 0.7) return true;
    if (d < near * 0.7 && !this.unseen(player, c.x, c.z)) return true; // it has been standing there all the time
    const fits = (h) => h >= c.s.zone[0] && h <= c.s.zone[1];
    const at = life.land.find(rnd, player.x, player.z, near, far, (h, x, z) => fits(h) && this.unseen(player, x, z), 60) ?? life.land.find(rnd, player.x, player.z, near, far, fits, 30);
    if (!at) return false;
    Object.assign(c, { x: at.x, z: at.z, h: at.h });
    c.y = life.level(c);
    return true;
  }

  /** Nobody who eats this animal is about: a rival comes, or one of the hunters of this place that was far away. */
  bring(player) {
    const { life, rnd } = this;
    const { hero } = player;
    const ids = [hero?.rival, ...life.fauna.map((f) => f.id).filter((id) => SPECIES[id]?.eats.has(player.id) && !['soar', 'hawk'].includes(SPECIES[id].kind) && !SPECIES[id].way?.think)].filter((id) => id && life.herd.kinds[id] && (id === hero?.rival || !SPECIES[id].day || awake(SPECIES[id].day, life.hour)));
    if (!ids.length) return;
    const s = SPECIES[rnd.pick(ids)];
    const { from } = how(s);
    const at = life.land.find(rnd, player.x, player.z, ...from, (h, x, z) => h >= s.zone[0] && h <= s.zone[1] && this.unseen(player, x, z), 60);
    if (!at) return;
    const c = life.add(s, at.x, at.z, s.id === hero?.rival ? { size: player.size * 1.18 } : {});
    this.take(c, 'search', player);
  }

  /** From now on this one hunts us, and nobody else. step: where it starts. */
  take(c, step, player) {
    if (this.by && this.by !== c) return;
    this.by = c;
    Object.assign(c, { hunts: step, eye: step === 'search' ? 0 : 1, since: 0, tries: how(c.s).tries, sure: { x: player.x, z: player.z }, lead: null, prey: null, state: 'go', goal: null, food: 0.5, hid: 0, told: false, grabs: 0 });
    if (step !== 'search') this.notice(c, player);
  }

  notice(c, player) {
    Object.assign(c, { hunts: 'stalk', eye: 1, since: 0, prey: player, state: 'hunt', hid: 0 });
    this.life.on('notice', c);
    player.on?.('spotted', c);
  }

  /** It gives up and walks off, or something ended the hunt. won: the player got away from one that had seen it. */
  leave(player, won) {
    const { life, by: c } = this;
    this.by = null;
    this.wait = this.rest(player);
    if (!c) return;
    const a = Math.atan2(c.x - player.x, c.z - player.z) + this.rnd.range(-0.6, 0.6);
    Object.assign(c, { hunts: null, pace: undefined, prey: null, state: 'go', food: 0.95, hurry: 1, t: 14, roll: 0, goal: { x: player.x + Math.sin(a) * 45, z: player.z + Math.cos(a) * 45 } });
    if (!life.all.includes(c)) return;
    if (won) player.on?.('away', c);
  }

  /** What the hunter can make out: near, in front of it, moving, and nothing in between. */
  sight(c, player, d) {
    const { land } = this.life;
    const front = Math.abs(around(c.yaw, Math.atan2(player.x - c.x, player.z - c.z))) < 1.15 || c.s.id === player.hero?.rival ? 1 : 0.5; // a rival follows our tracks
    let clear = 1;
    if (!player.hero?.sea) for (let i = 1; i < 4; i += 1) if (land.vegAt(c.x + ((player.x - c.x) * i) / 4, c.z + ((player.z - c.z) * i) / 4) > 1.6) clear *= 0.72;
    // very near it hears and smells us too, and a rival makes himself known from far off
    const seen = Math.max(player.seen, c.s.id === player.hero?.rival ? 0.75 : (how(c.s).lurks ? 0.62 : 0.42) * clamp(1.5 - d / how(c.s).rush));
    return seen * clamp(1.25 - d / (c.s.sight * 1.3)) * front * clear;
  }

  step(c, dt, player) {
    const { life, rnd, level } = this;
    const { s } = c;
    const own = how(s);
    c.since += dt;
    if (!c.alive || !life.all.includes(c) || c.state === 'flee' || !life.herd.kinds[s.id]) { this.leave(player, false); return; }
    if (c.hunts === 'grip') return; // player.js holds us
    const d = flat(c, player);
    if (c.state === 'strike') return;
    if (c.state === 'eat') { // the bite is over: hit or miss
      if (c.since < 0.9) return;
      c.tries -= 1;
      c.state = 'hunt';
      if (c.tries <= 0) { this.leave(player, player.hearts > 0); return; }
      Object.assign(c, { hunts: 'stalk', since: 0, prey: player });
    }
    const see = this.sight(c, player, d);
    const reachable = life.canReach(c, player) && (!player.perch || player.hero.flits);
    if (reachable && !player.air && see > 0.16) { c.sure = { x: player.x, z: player.z }; c.hid = 0; } else c.hid += dt;
    const go = Math.max(s.walk, life.swims(c) ? s.swim ?? 0 : 0);
    const size = s.kind === 'fish' ? c.size : 1;
    if (c.hunts === 'search' || c.hunts === 'lost') {
      c.eye = clamp(c.eye + dt * ((reachable && !player.air ? see * 2.6 * level.eye : 0) - (c.hunts === 'lost' ? 0.09 : 0.14)));
      if (c.eye >= 1 && reachable && player.grace <= 0) { this.notice(c, player); return; }
      if (!c.told && d < own.from[0] * 0.9) { c.told = true; life.on('near', c); }
      if (c.since > (c.hunts === 'lost' ? 8 : 24 + 12 * c.eye)) { this.leave(player, c.hunts === 'lost'); return; }
      if (!c.goal || flat(c, c.goal) < 0.6 + s.reach * 0.5) {
        // it does not know where we are, only that something is there
        const mid = c.hunts === 'lost' ? c.sure : player;
        const wide = c.hunts === 'lost' ? own.rush * 0.6 : Math.max(own.rush * 0.8, own.from[0] * 0.45);
        c.goal = life.land.find(rnd, mid.x, mid.z, 0.2, wide, (h) => h >= s.zone[0] && h <= s.zone[1], 20) ?? { x: mid.x, z: mid.z };
      }
      c.pace = Math.max(go * size * (c.hunts === 'lost' ? 1.7 : 1.5), Math.min((d - own.rush) / 7, (life.swims(c) ? s.dart ?? s.run : s.run) * size * 0.6)); // quicker while it is still far away
      Object.assign(c, { state: 'go', t: 5 });
      return;
    }
    // it has seen us
    if (player.grace > 0.3 || c.hid > (c.hunts === 'rush' ? 0.7 : 1.3)) {
      c.tries -= 1;
      if (c.tries < 0) { this.leave(player, true); return; } // too often: it gives up
      Object.assign(c, { hunts: 'lost', since: 0, eye: 0.55, prey: null, state: 'go', goal: { ...c.sure } });
      life.on('lost', c);
      return;
    }
    Object.assign(c, { state: 'hunt', prey: player, t: 5 });
    const flee = Math.max(1.1, (player.swims ? player.hero.water : player.hero.land) ?? 1); // never so fast that nothing helps
    const quick = Math.min((life.swims(c) ? s.dart ?? s.run : s.run) * size, flee * (player.hero.low || player.hero.sea ? 2.2 : 2.6)) * level.fast;
    const ahead = clamp(d / Math.max(quick, 1), 0, 0.5);
    const lead = { x: player.x + Math.sin(player.yaw) * player.v * ahead, z: player.z + Math.cos(player.yaw) * player.v * ahead };
    if (c.hunts === 'stalk') {
      c.goal = lead;
      c.pace = Math.min(quick * 0.7, Math.max(go * size * 1.6, player.v * 1.12));
      if (d < own.rush || (c.since > 9 && d < own.rush * 1.8)) Object.assign(c, { hunts: 'set', since: 0 }); else if (c.since > 16) this.leave(player, true);
    } else if (c.hunts === 'set') {
      c.goal = null;
      c.pace = 0;
      c.yaw += around(c.yaw, Math.atan2(player.x - c.x, player.z - c.z)) * Math.min(1, dt * 7);
      if (c.since > 0.42) { Object.assign(c, { hunts: 'rush', since: 0 }); life.on('rush', c); player.on?.('rush', c); }
    } else { // rush
      c.goal = lead;
      c.pace = quick;
      const reach = s.reach * c.size + (player.reachable ?? 0.1);
      if (d < reach * 0.95 && Math.abs(player.y - c.y) < life.tall(c)) { life.strike(c, player); Object.assign(c, { since: 0, goal: lead }); return; }
      if (c.since > own.last) { c.tries -= 1; if (c.tries > 0 && d < own.rush * 1.3) Object.assign(c, { hunts: 'stalk', since: 0 }); else this.leave(player, true); }
    }
  }

  /** How much danger there is, from 0 to 1: sound, picture and marks follow it. */
  feel(dt, player) {
    const { by, life } = this;
    let want = this.near; // a boat or people: main.js says how close
    if (by) {
      const near = clamp(1.1 - flat(by, player) / (how(by.s).from[1] * 1.1));
      want = { search: 0.12 + 0.2 * near + 0.4 * by.eye, stalk: 0.62 + 0.2 * near, set: 0.85, rush: 1, grip: 1, lost: 0.35 + 0.2 * near }[by.hunts] ?? 0;
    }
    life.all.forEach((c) => { if (c.prey === player && c !== by && ['hunt', 'dive', 'strike'].includes(c.state)) want = Math.max(want, 0.6 + 0.4 * clamp(1.2 - flat(c, player) / 14)); });
    if (!player.alive) want = 0;
    this.danger = damp(this.danger, want, want > this.danger ? 3.5 : 0.7, dt);
  }

  update(dt, player) {
    const active = !player.hero?.alone && player.alive && player.hero && player.state !== 'sleep' && player.s;
    if (!active) { if (this.by) { this.by.hunts = null; this.by.pace = undefined; this.by = null; } this.feel(dt, player); return; }
    if (this.by) this.step(this.by, dt, player);
    else if (player.grace <= 0) {
      this.wait -= dt * (0.7 + 0.6 * clamp(player.seen)); // whoever is loud is found sooner
      if (this.wait <= 0 && !busy(this.life, player)) this.send(player);
    }
    this.feel(dt, player);
  }
}

/** Is somebody after us already, by a way of its own? */
function busy(life, player) { return life.all.some((c) => c.prey === player); }
