// The day of an animal: what to do next, how far along it is, and what the day taught.
import { HEROES } from './player.js';
import { clamp, random } from './util.js';

/** Hour the day begins and the hours in which the animal looks for its bed. */
export const DAYS = {
  american_alligator: { begin: 8.2, bed: [19.6, 6], word: 'Sleep' },
  great_blue_heron: { begin: 7.7, bed: [19.3, 6], word: 'Roost' },
  pig_frog: { begin: 17.2, bed: [4.6, 12], word: 'Hide and sleep' },
};
const MEAL = { american_alligator: 'Catch', great_blue_heron: 'Spear', pig_frog: 'Snap up' };
const within = ([a, b], h) => (a < b ? h >= a && h < b : h >= a || h < b);

export default class Story {
  constructor(player, life, day, seed) {
    Object.assign(this, { player, life, day, rnd: random(seed + day * 17) });
    this.plan = this.goals();
    this.at = 0;
    this.eaten = {};
    this.on = () => {};
    this.begin();
  }

  goals() {
    const { id } = this.player;
    const n = Math.min(3 + this.day - 1, 6);
    const eat = { kind: 'eat', need: n, text: `${MEAL[id]} ${n} ${id === 'pig_frog' ? 'insects or crayfish' : 'meals'}`, hint: { american_alligator: 'Drift close, then bite. Slow is quiet.', great_blue_heron: 'Wade slowly and stand still. Fish forget you.', pig_frog: 'Creep up on a grasshopper or dragonfly, then use your tongue.' }[id] };
    const mate = { kind: 'mate', need: 1, text: { american_alligator: 'Bellow for a mate', great_blue_heron: 'Find your mate and call', pig_frog: 'Sing for a mate' }[id], hint: { american_alligator: 'Lie in the water and call. The deeper the bellow, the bigger the gator.', great_blue_heron: 'Fly to the mark. Pairs greet each other near the nest.', pig_frog: 'Sit in the shallows and grunt like a pig.' }[id] };
    const bed = { kind: 'bed', need: 1, text: { american_alligator: 'Rest among the plants', great_blue_heron: 'Roost in a tree', pig_frog: 'Hide in thick plants and sleep' }[id], hint: { american_alligator: 'When it is dark, lie still by the bank.', great_blue_heron: 'When it gets dark, land on a tree top.', pig_frog: 'Before the sun is up, sit still among tall plants.' }[id] };
    if (id === 'american_alligator') return [{ kind: 'bask', need: 8, text: 'Warm up in the sun', hint: 'Alligators cannot make their own heat. Climb out on a bank and lie still.' }, eat, mate, bed];
    if (id === 'great_blue_heron') return [eat, { kind: 'high', need: 1, text: 'Fly up to a tree top', hint: 'Tap Fly, hold it to climb, let go to glide. Come close to a tree top to land.' }, mate, bed];
    return [eat, { kind: 'cover', need: 7, text: 'Hide in the plants', hint: 'Herons, snakes and gators hunt frogs. Sit still in tall plants.' }, mate, bed];
  }

  get goal() { return this.plan[this.at]; }

  begin() {
    const { goal, player, life } = this;
    if (!goal) return;
    goal.have = 0;
    this.mate = null;
    this.spot = null;
    this.near = 0;
    if (goal.kind === 'mate') {
      const s = player.s;
      const far = { american_alligator: [22, 34], great_blue_heron: [40, 70], pig_frog: [4, 8] }[player.id];
      const at = life.land.find(this.rnd, player.x, player.z, ...far, (h) => h >= s.like[0] && h <= s.like[1], 200) ?? { x: player.x + far[0], z: player.z };
      this.mate = life.add(s, at.x, at.z, { keep: true, mate: true, size: player.size * (player.id === 'pig_frog' ? 1.08 : 0.86) });
    }
    this.on('goal', goal);
  }

  done() {
    this.on('done', this.goal);
    this.at += 1;
    this.begin();
  }

  ate(p) {
    this.eaten[p.s.id] = (this.eaten[p.s.id] ?? 0) + 1;
    const { goal } = this;
    if (goal?.kind === 'eat') { goal.have += 1; if (goal.have >= goal.need) this.done(); }
  }

  /** The player called. */
  called() {
    const { goal, mate, player } = this;
    if (goal?.kind !== 'mate' || !mate) return;
    const d = Math.hypot(mate.x - player.x, mate.z - player.z);
    if (player.id === 'great_blue_heron' && d > 14) { this.on('far'); return; }
    mate.follow = player;
    mate.gap = { american_alligator: 3.1, great_blue_heron: 1.5, pig_frog: 0.2 }[player.id];
    mate.answer = 2.2;
  }

  /** Can the animal lie down here now? */
  get bed() {
    const { player, life } = this;
    if (this.goal?.kind !== 'bed' || !within(DAYS[player.id].bed, life.hour) || player.air || player.state !== 'free') return false;
    if (player.id === 'great_blue_heron') return Boolean(player.perch);
    if (player.still < 1) return false;
    return this.covered || (player.id === 'american_alligator' && player.h > -0.9);
  }

  get covered() { const { x, z } = this.player; const { land } = this.life; return land.coverAt(x, z, 0) > 0.42 || land.vegAt(x, z) > 0.5; }

  update(dt, sun) {
    const { goal, player, mate, life } = this;
    if (!goal || !player.alive) return;
    if (goal.kind === 'bask' && player.h > -0.12 && player.still > 0.6 && sun > 0.02) { goal.have = Math.min(goal.need, goal.have + dt); if (goal.have >= goal.need) this.done(); }
    if (goal.kind === 'cover') { if (player.still > 0.5 && this.covered) { goal.have += dt; if (goal.have >= goal.need) this.done(); } }
    if (goal.kind === 'high' && player.perch) this.done();
    if (mate) {
      if (mate.answer > 0) { mate.answer -= dt; if (mate.answer <= 0) this.on('answer', mate); }
      let d = Math.hypot(mate.x - player.x, mate.z - player.z);
      // a mate that found no way round comes from another side
      if (mate.follow && d > mate.gap * 2) { mate.lost = (mate.lost ?? 0) + dt; if (mate.lost > 28) { mate.lost = 0; const at = life.land.find(this.rnd, player.x, player.z, mate.gap * 1.6, mate.gap * 3, (h) => h >= mate.s.zone[0] && h <= mate.s.zone[1], 80) ?? { x: player.x + mate.gap, z: player.z }; mate.x = at.x; mate.z = at.z; d = Math.hypot(at.x - player.x, at.z - player.z); } }
      if (mate.follow && d < mate.gap * 1.5) { mate.near = (mate.near ?? 0) + dt; if (mate.near > 3.2) { mate.keep = false; mate.mate = false; mate.follow = null; life.stats.pairs = (life.stats.pairs ?? 0) + 1; this.on('pair', mate); this.mate = null; this.done(); } }
    }
  }

  /** The nearest tree top for a heron, or tall plants for a frog. */
  shelter() {
    const { player: { id, x, z }, life } = this;
    if (id === 'great_blue_heron') return life.flora.perch(() => 0.5, x, z, 420);
    for (let far = 3; far < 100; far *= 2) {
      const at = life.land.find(this.rnd, x, z, 0, far, (h, px, pz) => h > -0.35 && h < 0.6 && life.land.coverAt(px, pz, 0) > 0.5, 60);
      if (at) return { x: at.x, y: Math.max(0, at.h), z: at.z };
    }
    return null;
  }

  /** Where the next thing to do is, if it has a place. */
  mark() {
    const { mate, player, goal } = this;
    if (mate) return mate.follow ? null : { x: mate.x, y: mate.y + HEROES[player.id].look + 0.4, z: mate.z };
    const frog = player.id === 'pig_frog';
    if (goal?.kind !== 'high' && goal?.kind !== 'cover' && (goal?.kind !== 'bed' || player.id === 'american_alligator')) return null;
    if (frog ? this.covered : player.perch) { this.spot = null; return null; }
    // look again when the last answer is behind us
    if (!this.spot || Math.hypot(this.spot.x - player.x, this.spot.z - player.z) > this.near + 12) { this.spot = this.shelter(); this.near = this.spot ? Math.hypot(this.spot.x - player.x, this.spot.z - player.z) : 0; }
    return this.spot && { x: this.spot.x, y: this.spot.y + (frog ? 0.3 : 0.8), z: this.spot.z };
  }

  /** Game hours for each real second. Slow at dawn and dusk, quick once only the wait for bed is left. */
  pace(hour, rise, fall) {
    const edge = Math.min(Math.abs(hour - rise), Math.abs(hour - fall));
    const wait = this.goal?.kind === 'bed' && !within(DAYS[this.player.id].bed, hour) ? 3.4 : 1;
    return (1 / 27) * (0.55 + 0.45 * clamp(edge / 1.4)) * wait;
  }
}
