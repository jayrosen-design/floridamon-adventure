// The day of an animal: what to do next, how far along it is, and what the day taught.
import { HEROES } from './heroes.js';
import { clamp, random } from './util.js';

const within = ([a, b], h) => (a < b ? h >= a && h < b : h >= a || h < b);

export default class Story {
  constructor(player, life, day, seed) {
    Object.assign(this, { player, life, day, hero: HEROES[player.id], rnd: random(seed + day * 17) });
    this.plan = this.hero.plan(Math.min(3 + day - 1, 6), life.place);
    this.at = 0;
    this.eaten = {};
    this.on = () => {};
    this.begin();
  }

  get goal() { return this.plan[this.at]; }

  begin() {
    const { goal, player, life, hero } = this;
    if (!goal) return;
    goal.have = 0;
    this.mate = null;
    this.spot = null;
    this.near = 0;
    if (goal.kind === 'mate') {
      const s = player.s;
      const { far, size } = hero.mate;
      const at = life.land.find(this.rnd, player.x, player.z, ...far, (h) => h >= s.like[0] && h <= s.like[1], 200) ?? { x: player.x + far[0], z: player.z };
      this.mate = life.add(s, at.x, at.z, { keep: true, mate: true, size: player.size * size });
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
    this.did('eat');
  }

  /** The player did what only this animal does. */
  did(kind) {
    const { goal } = this;
    if (goal?.kind === kind) { goal.have += 1; if (goal.have >= goal.need) this.done(); }
  }

  /** The player called. */
  called() {
    const { goal, mate, player, hero } = this;
    if (goal?.kind !== 'mate' || !mate) return;
    const d = Math.hypot(mate.x - player.x, mate.z - player.z);
    if (d > (hero.mate.heard ?? 1e9)) { this.on('far'); return; }
    mate.follow = player;
    mate.gap = hero.mate.gap;
    mate.answer = 2.2;
  }

  /** Can the animal lie down here now? */
  get bed() {
    const { player, life, hero } = this;
    if (this.goal?.kind !== 'bed' || !within(hero.bed, life.hour) || player.air || player.state !== 'free') return false;
    if (hero.rests) return hero.rests(this);
    if (hero.home === 'tree') return Boolean(player.perch);
    if (player.still < 1) return false;
    return Boolean(hero.sea) || this.covered || (player.id === 'american_alligator' && player.h > -0.9);
  }

  get covered() { const { x, z, perch } = this.player; const { land } = this.life; return Boolean(this.hero.flits && perch?.id) || land.coverAt(x, z, 0) > 0.42 || land.vegAt(x, z) > 0.5; }

  update(dt, sun) {
    const { goal, player, mate, life } = this;
    if (!goal || !player.alive) return;
    if (goal.kind === 'bask' && (player.h > -0.12 || player.perch) && player.still > 0.6 && sun > 0.02) { goal.have = Math.min(goal.need, goal.have + dt); if (goal.have >= goal.need) this.done(); }
    if (goal.kind === 'cover') { if (player.still > 0.5 && this.covered) { goal.have += dt; if (goal.have >= goal.need) this.done(); } }
    if (goal.kind === 'high' && player.perch) this.done();
    this.hero.goals?.[goal.kind]?.step?.(this, dt, sun);
    if (mate) {
      if (mate.answer > 0) { mate.answer -= dt; if (mate.answer <= 0) this.on('answer', mate); }
      let d = Math.hypot(mate.x - player.x, mate.z - player.z);
      // a mate that found no way round comes from another side
      if (mate.follow && d > mate.gap * 2) { mate.lost = (mate.lost ?? 0) + dt; if (mate.lost > 28) { mate.lost = 0; const at = life.land.find(this.rnd, player.x, player.z, mate.gap * 1.6, mate.gap * 3, (h) => h >= mate.s.zone[0] && h <= mate.s.zone[1], 80) ?? { x: player.x + mate.gap, z: player.z }; mate.x = at.x; mate.z = at.z; d = Math.hypot(at.x - player.x, at.z - player.z); } }
      if (mate.follow && d < mate.gap * 1.5) { mate.near = (mate.near ?? 0) + dt; if (mate.near > 3.2) { mate.keep = false; mate.mate = false; mate.follow = null; life.stats.pairs = (life.stats.pairs ?? 0) + 1; this.on('pair', mate); this.mate = null; this.done(); } }
    }
  }

  /** The nearest tree top for a heron, a leafy plant for a butterfly, or tall plants for a frog. */
  shelter() {
    const { player: { x, z }, life, hero } = this;
    if (hero.flits) return life.blooms(x, z, 40)[0] ?? null;
    if (hero.home === 'tree') return life.flora.perch(() => 0.5, x, z, 420);
    for (let far = 3; far < 100; far *= 2) {
      const at = life.land.find(this.rnd, x, z, 0, far, (h, px, pz) => h > -0.35 && h < 0.6 && life.land.coverAt(px, pz, 0) > 0.5, 60);
      if (at) return { x: at.x, y: Math.max(0, at.h), z: at.z };
    }
    const at = life.land.find(this.rnd, x, z, 0, 100, (h, px, pz) => h > -0.35 && life.land.vegAt(px, pz) > 2, 200); // no reeds here: under a tree
    return at ? { x: at.x, y: Math.max(0, at.h), z: at.z } : null;
  }

  /** For a slide: the nearest bank to climb, and from there the nearest water. */
  bank() {
    const { player: { x, z, h, run }, life: { land } } = this;
    const dry = h > 0.04 || (run > 0 && this.dry); // on the way down it stays on the water
    if (this.spot && this.dry === dry) return this.spot;
    this.dry = dry;
    this.spot = null;
    for (let i = 0; i < 1200 && !this.spot; i += 1) { // rings that grow by 5 cm at each step
      const p = { x: x + Math.cos(i * 0.4) * i * 0.05, z: z + Math.sin(i * 0.4) * i * 0.05 };
      const at = land.height(p.x, p.z);
      if (dry ? at < -0.3 : at > 0.07 && at < 0.6) this.spot = { ...p, y: Math.max(at, 0) + 0.3 };
    }
    return this.spot;
  }

  /** Where the next thing to do is, if it has a place. */
  mark() {
    const { mate, player, goal, hero, life } = this;
    if (mate) return mate.follow ? null : { x: mate.x, y: mate.y + hero.look + 0.4, z: mate.z };
    const own = hero.goals?.[goal?.kind]?.mark;
    if (own) return own(this);
    if (goal?.kind === 'eat') {
      if (hero.sea) return life.all.find((c) => c.echo > 0 && c.first) ?? null;
      const f = hero.flits && !player.perch && life.blooms(player.x, player.z, 40).find(life.full);
      return f && f.d > 1.6 ? { x: f.x, y: f.y + 0.2, z: f.z } : null;
    }
    if (goal?.kind === 'slide') return this.bank();
    if (!hero.home || !['high', 'cover', 'bed'].includes(goal?.kind)) return null;
    const tree = hero.home === 'tree';
    if (tree || hero.flits ? player.perch : this.covered) { this.spot = null; return null; }
    // look again when the last answer is behind us
    if (!this.spot || Math.hypot(this.spot.x - player.x, this.spot.z - player.z) > this.near + 12) { this.spot = this.shelter(); this.near = this.spot ? Math.hypot(this.spot.x - player.x, this.spot.z - player.z) : 0; }
    return this.spot && { x: this.spot.x, y: this.spot.y + (tree ? 0.8 : 0.3), z: this.spot.z };
  }

  /** Game hours for each real second. Slow at dawn and dusk, quick once only the wait for bed is left. */
  pace(hour, rise, fall) {
    const edge = Math.min(Math.abs(hour - rise), Math.abs(hour - fall));
    const wait = this.goal?.kind === 'bed' && !within(this.hero.bed, hour) ? 3.4 : 1;
    return (1 / 27) * (0.55 + 0.45 * clamp(edge / 1.4)) * wait;
  }
}
