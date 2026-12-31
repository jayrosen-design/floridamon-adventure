// The animal you are: how it walks, swims, flies, hunts, hides and tires.
import { fresh } from './climate.js';
import { HEROES } from './heroes.js';
import { SPECIES } from './species.js';
import { around, clamp, damp, lerp, smooth, turnTo } from './util.js';

export default class Player {
  constructor(id, life, { x, z, yaw = 0 }) {
    const s = SPECIES[id];
    Object.assign(this, { id, s, hero: HEROES[id], life, land: life.land, x, z, y: 0, yaw, pitch: 0, roll: 0, bend: 0, v: 0, vy: 0, size: HEROES[id].size, phase: 0, clip: 'idle', old: null, oldPhase: 0, mix: 0, tone: 1, glow: 0, flash: 0, seed: 3 });
    Object.assign(this, { alive: true, air: false, under: false, perch: null, pad: 0, state: 'free', t: 0, grace: 3, food: 0.72, rest: 1, hearts: 3, seen: 0.5, still: 0, target: null, charge: 0, run: 0, reachable: this.size * HEROES[id].thick, near: HEROES[id].near });
    this.on = () => {};
    this.held = null; // what is in the mouth
    this.h = this.land.height(x, z);
    this.y = life.level(this);
    this.sick = 0;
    this.rain = 0; // set by the game, because rain is heavy for small wings
    this.body = fresh(); // climate.js: how hot, cold or dry it is
    this.hero.born?.(this);
  }

  get swims() { return Boolean(this.hero.sea) || (this.life.swims(this) && !this.pad); }

  /** One step. input: {x, y} on the stick, main / second pressed or held. view: the way the camera looks. */
  update(dt, stick, input, view, night) {
    const { hero } = this;
    this.t += dt;
    this.grace = Math.max(0, this.grace - dt);
    this.flash = Math.max(0, this.flash - dt * 1.6);
    this.mix = Math.max(0, this.mix - dt * 6);
    this.sick = Math.max(0, this.sick - dt);
    this.run = Math.max(0, this.run - dt);
    if (this.state === 'call' && this.t > this.callFor) this.state = 'free'; // here, so that it also ends in a tree
    const push = this.state === 'sleep' || !this.alive ? 0 : Math.hypot(stick.x, stick.y) * this.body.vigor; // slower when too hot, too cold or too dry
    const way = push > 0.02 ? Math.atan2(Math.sin(view) * stick.y - Math.cos(view) * stick.x, Math.cos(view) * stick.y + Math.sin(view) * stick.x) : null;
    this.aim(night);
    if (this.alive && this.state !== 'sleep' && !this.jaws) this.act(input);
    if (this.jaws) this.struggle(dt, stick, input);
    else if (hero.steer) hero.steer(this, dt, way, push, input);
    else if (this.state === 'leap') this.fall(dt, way);
    else if (this.air) this.fly(dt, way, push, input);
    else this.walk(dt, way, push);
    this.carry(dt);
    this.hide(dt, push, night);
    if (this.alive) this.live(dt);
  }

  // ---- wanting ----
  live(dt) {
    const { hero, body: { hot } } = this;
    if (this.state === 'sleep') { this.rest = Math.min(1, this.rest + dt * 0.12); return; }
    this.food = Math.max(0, this.food - dt * hero.hunger * this.life.hunt.level.need * (this.run > 0 || this.air ? 1.5 : 1) * (this.sick > 0 ? 2.5 : 1) * (1 + 0.6 * hot));
    this.rest = Math.max(0, this.rest - dt * (1 + 1.5 * hot) * (hero.sea ? 0 : this.air ? 0.006 : this.run > 0 ? 0.02 : 0.0021)); // eslint-disable-line no-nested-ternary
    if (this.still > 2 && !this.air) this.rest = Math.min(1, this.rest + dt * (1 - 0.6 * hot) * (hero.flits ? 0.05 : 0.012));
    hero.needs?.(this, dt);
    if (this.food <= 0) { this.empty = (this.empty ?? 0) + dt; if (this.empty > 14) { this.empty = 0; this.lose('hunger'); } } else this.empty = 0;
    // a well-fed animal heals
    if (this.food > 0.6 && this.hearts < 3) { this.heal = (this.heal ?? 0) + dt; if (this.heal > (hero.mends ?? 32)) { this.heal = 0; this.hearts += 1; this.on('heal'); } }
  }

  lose(why, by) {
    if (!this.alive) return;
    this.hearts -= 1;
    this.end = { why, by };
    this.flash = 1;
    this.grace = 2.6;
    this.on('hurt', { why, by });
    if (this.hearts <= 0) { this.alive = false; this.on('die', { why, by }); }
  }

  /** Called by the food chain when jaws or a bill close on us. */
  hurt(by) {
    if (this.grace > 0 || !this.alive || this.jaws) return;
    if (by.hunts && !this.hero.flits) { by.grabs = (by.grabs ?? 0) + 1; this.jaws = { by, k: 0.25 / by.grabs, left: this.life.hunt.level.hold, side: 0 }; by.hunts = 'grip'; this.on('grab', by); return; } // eslint-disable-line no-param-reassign
    this.wound(by);
  }

  /** In the jaws: every press and every turn of the stick loosens them a little. Holding the button down is enough only where hunters are calm. The second time it holds tighter. */
  struggle(dt, stick, input) {
    const { jaws } = this;
    const { by } = jaws;
    const side = Math.sign(stick.x) * (Math.abs(stick.x) > 0.35 ? 1 : 0);
    if (side && side !== jaws.side) { jaws.side = side; jaws.k += 0.09; }
    if (input.took('main')) { jaws.k += 0.13; this.on('yank'); }
    if (input.took('second')) jaws.k += this.hero.sheds?.(this) ? 1 : 0.13; // a crab leaves its claw behind
    jaws.k += dt * (input.held.main || input.held.second ? 0.26 : -0.06);
    jaws.left -= dt;
    // held in the mouth and shaken
    const t = this.t * 11;
    const far = (this.life.herd.kinds[by.s.id]?.head.size[2] ?? 0.5) * by.size * 0.36 + this.reachable * 0.6;
    by.yaw += Math.cos(t) * 1.1 * dt;
    if (/alligator|crocodile/.test(by.s.id) && this.h < -0.35) { by.roll += dt * 5.5; this.roll = by.roll; }
    this.x = damp(this.x, by.x + Math.sin(by.yaw) * far, 14, dt);
    this.z = damp(this.z, by.z + Math.cos(by.yaw) * far, 14, dt);
    this.y = damp(this.y, by.y + (this.hero.sea ? 0 : 0.06 * by.size), 10, dt);
    this.h = this.land.height(this.x, this.z);
    Object.assign(this, { v: 0, vy: 0, vx: 0, vz: 0, air: false, perch: null, loading: false });
    if (this.state !== 'free') this.state = 'free';
    const free = jaws.k >= 1;
    if (!free && jaws.left > 0) return;
    this.jaws = null;
    this.roll = 0;
    by.roll = 0;
    Object.assign(by, { state: 'eat', t: 1.6, since: 0, hunts: 'stalk' });
    if (free) { this.throwClear(by, 1.6); this.grace = 1.7; this.flash = 0.6; this.rest = Math.max(0.1, this.rest - 0.12); this.on('free', by); } else this.wound(by);
  }

  wound(by) {
    this.throwClear(by);
    if (this.hero.flits) { this.perch = null; this.air = true; this.state = 'free'; }
    this.lose('eaten', by);
  }

  /** It throws us clear, so there is a chance to run. */
  throwClear(by, k = 1) {
    const a = Math.atan2(this.x - by.x, this.z - by.z);
    const far = (this.hero.back < 1 ? 0.35 : 0.8) * k;
    this.x += Math.sin(a) * far;
    this.z += Math.cos(a) * far;
  }

  warn(by) { if (this.grace <= 0) this.on('warn', by); }

  /** How easily others notice us, 0 to about 1.3. */
  hide(dt, push, night) {
    const { hero, land } = this;
    this.still = this.v < 0.05 && !this.air ? this.still + dt : 0;
    const cruise = this.swims ? hero.water : hero.land;
    let seen = this.air && !hero.flits ? 1.2 : 0.26 + 0.74 * clamp(this.v / cruise);
    if (this.still > 1.2) seen = 0.17;
    if (hero.sea) { this.seen = damp(this.seen, 0.4 + seen * 0.6, 3, dt); return; } // nothing to hide behind in open water
    if (this.under) seen *= 0.32; else if (this.swims && hero.low) seen *= 0.72; // only eyes and nose show
    if (!this.air) seen *= 1 - 0.38 * land.coverAt(this.x, this.z, 0);
    seen *= 1 - 0.3 * night;
    this.seen = damp(this.seen, seen, seen > this.seen ? 6 : 2.2, dt);
  }

  // ---- hunting ----
  can(p) { return p.alive && !p.keep && this.s.eats.has(p.young ? `${p.s.id}_young` : p.s.id) && (this.id !== 'pig_frog' || p.s.id !== 'everglades_crayfish' || p.size < 1); }

  /** Marks the prey that the next bite would go for. */
  aim() {
    const { hero } = this;
    if (this.target) this.target.glow = 0;
    this.target = null;
    if (!this.alive || this.state !== 'free') return;
    if (hero.sense) { hero.sense(this); return; }
    if (this.perch || this.air) return;
    let best = 1e9;
    const far = (hero.reach + hero.lunge) * 1.02;
    this.life.all.forEach((p) => {
      const [dx, dz] = [p.x - this.x, p.z - this.z];
      const d = Math.hypot(dx, dz) - p.size * (p.s.far > 40 ? 0.25 : 0.03);
      if (d > far * 1.35 || !this.can(p) || (p.air && p.y - this.y > (this.id === 'pig_frog' ? 0.7 : 1.6)) || p.y < this.y - 1.5) return;
      const off = Math.abs(around(this.yaw, Math.atan2(dx, dz)));
      const k = d + off * far * 0.35;
      if (off < hero.cone * (d < hero.reach ? 1.5 : 1) && k < best) { best = k; this.target = p; }
    });
    if (this.target) this.target.glow = Math.hypot(this.target.x - this.x, this.target.z - this.z) < far ? 1 : 0.35;
  }

  act(input) {
    const { hero, life } = this;
    if (this.state !== 'free') return;
    if (hero.press?.(this, input)) return;
    if (input.took('main')) {
      if (this.air || this.perch) { this.on('no'); return; }
      this.state = 'attack';
      this.t = 0;
      this.done = false;
      this.prey = this.target;
      life.play(this, hero.clip, 0, true);
      this.on('attack');
      if (this.prey) { const d = Math.hypot(this.prey.x - this.x, this.prey.z - this.z); this.dash = clamp((d - hero.reach * 0.8) / hero.hit, 0, hero.lunge / hero.hit); } else this.dash = (hero.lunge * 0.4) / hero.hit;
    }
    if (!hero.press) this.second(input);
  }

  second(input) {
    const pressed = input.took('second');
    const { held } = input;
    if (this.hero.low) {
      if (!pressed) return;
      if (this.swims) { this.under = !this.under; this.on(this.under ? 'dive' : 'rise'); } else if (this.rest > 0.12) { this.run = 2.4; this.slid = false; this.on('run'); }
    } else if (this.hero.flies) {
      if (pressed && !this.air && this.state === 'free') { this.leaves = this.perch ? this.t + 6 : 0; this.air = true; this.perch = null; this.vy = 3; this.v = Math.max(this.v, 3.4); this.up = 0.8; this.mix = 0; this.clip = 'move'; this.on('fly'); }
    } else {
      // the frog gathers its legs while the button is down and jumps when it is let go
      if (pressed) { this.loading = true; this.charge = 0; }
      if (this.loading && held.second) this.charge = Math.min(1, this.charge + 0.028);
      else if (this.loading) { this.loading = false; this.jump(this.charge); }
    }
  }

  jump(k) {
    if (this.swims) { this.kick = 0.55; this.under = true; this.dived = 1.1 + k; this.on('kick'); return; }
    this.state = 'leap';
    this.t = 0;
    this.vy = 1.95 + 1.25 * k;
    this.v = 1.9 + 1.9 * k;
    this.span = (2 * this.vy) / 9.8;
    this.life.play(this, 'leap', 0.5, true);
    this.on('leap');
  }

  strike() {
    const { hero, life } = this;
    const p = this.prey;
    this.done = true;
    const far = (hero.reach + hero.lunge * 0.35) * 1.15 + (p ? p.size * (p.s.far > 40 ? 0.3 : 0.05) : 0);
    if (!p?.alive || Math.hypot(p.x - this.x, p.z - this.z, hero.sea ? p.y - this.y : 0) > far) { this.on('miss', p); if (p?.alive) life.flee(p, this); return; }
    life.eaten(p, this);
    const small = this.id === 'american_alligator' ? clamp(p.s.feed * 1.2, 0.3, 1) : 1;
    this.food = Math.min(1, this.food + p.s.feed * hero.meal * small);
    this.held = { p, t: 0, x: p.x, y: p.y, z: p.z };
    p.glow = 0;
    this.on('eat', p);
  }

  /** What was caught hangs in the bill or the jaws for a moment, then it is swallowed. */
  carry(dt) {
    const c = this.held;
    if (!c) return;
    c.t += dt;
    const [s, k] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const [far, up, stay] = this.hero.mouth(c.t);
    const near = smooth(0, this.id === 'pig_frog' ? 0.14 : 0.08, c.t);
    const { p } = c;
    p.x = lerp(c.x, this.x + s * far * this.size, near);
    p.z = lerp(c.z, this.z + k * far * this.size, near);
    p.y = lerp(c.y, this.y + up * this.size, near);
    p.yaw = this.yaw + 1.57;
    p.pitch = 0;
    c.size ??= p.size;
    p.size = c.size * (1 - smooth(stay * 0.75, stay, c.t));
    p.phase = (p.phase + dt * 3) % 1;
    if (c.t > stay) this.held = null;
  }

  // ---- moving ----
  walk(dt, way, push) {
    const { hero, life, land } = this;
    const { life: { herd } } = this;
    const clips = herd.kinds[this.id].head.clips;
    const wet = this.swims;
    let want = push * (wet ? hero.water : hero.land) * (this.run > 0 ? 3 : 1) * (this.sick > 0 ? 0.6 : 1) * (this.rest < 0.08 ? 0.6 : 1);
    if (this.state === 'attack') {
      if (!this.done && this.prey?.alive) this.yaw = turnTo(this.yaw, Math.atan2(this.prey.x - this.x, this.prey.z - this.z), 9 * dt);
      want = this.t < hero.hit ? this.dash : 0;
      this.v = this.t < hero.hit ? damp(this.v, want, 24, dt) : damp(this.v, 0, 7, dt);
      if (!this.done && this.t >= hero.hit) this.strike();
      if (this.t > hero.over) this.state = 'free';
    } else {
      if (this.kick > 0) { this.kick -= dt; want = 2.1; }
      if (this.loading || this.perch) want = 0;
      if (way !== null) {
        const before = this.yaw;
        const rate = hero.turn * (wet ? 1 : 0.9) * (this.run > 0 ? 1.3 : 1);
        this.yaw = turnTo(this.yaw, way, rate * dt * (0.45 + 0.55 * push));
        const spin = around(before, this.yaw) / Math.max(dt, 0.001);
        this.bend = damp(this.bend, this.id === 'american_alligator' ? clamp(spin * 0.16, -0.4, 0.4) : 0, 5, dt);
        want *= clamp(1.25 - Math.abs(around(this.yaw, way)) * 0.55, 0.2, 1);
      } else { this.bend = damp(this.bend, 0, 3, dt); if (!(this.kick > 0)) want = 0; }
      this.v = damp(this.v, want, want > this.v ? (this.kick > 0 ? 14 : 5) : (wet ? 1.8 : 9), dt); // eslint-disable-line no-nested-ternary
    }
    const [ox, oz] = [this.x, this.z];
    this.x += Math.sin(this.yaw) * this.v * dt;
    this.z += Math.cos(this.yaw) * this.v * dt;
    let h = land.height(this.x, this.z);
    if (hero.deepest !== undefined && h < hero.deepest && !this.perch) { // too deep to stand: slide along the edge
      const old = land.height(ox, oz);
      const [sx, sz] = land.slope(this.x, this.z, 0.5);
      const g = Math.hypot(sx, sz) || 1;
      const k = clamp((Math.max(hero.deepest, old - 0.02) - h) / g, 0, 0.3);
      this.x += (sx / g) * k;
      this.z += (sz / g) * k;
      h = land.height(this.x, this.z);
      this.on('deep');
    }
    if (this.perch) return this.sit(dt);
    land.clearOf(this, hero.width);
    this.h = land.height(this.x, this.z);
    if (this.id === 'pig_frog') this.pads(dt);
    if (this.run > 0 && this.swims && !this.slid) { this.slid = true; this.on('slide'); }
    if (this.dived > 0) { this.dived -= dt; if (this.dived <= 0) this.under = false; }
    if (!this.swims) this.under = false;
    const y = this.pad ? this.pad : life.level(this);
    this.y = damp(this.y, y, wet ? 3.2 : 16, dt);
    if (wet || this.pad) { const dive = clamp((y - this.y) * -0.7, -0.4, 0.4); this.pitch = damp(this.pitch, dive, 4, dt); this.roll = damp(this.roll, 0, 5, dt); } else life.lean(this, dt);
    // legs and tail keep time with the ground covered
    if (this.state === 'attack' || this.state === 'call') { life.advance(this, dt / clips[this.clip].seconds); return null; }
    if (this.loading) { life.play(this, 'leap'); this.phase = damp(this.phase, 0.42 + 0.06 * this.charge, 12, dt); return null; }
    let clip = 'idle';
    if (this.v > (this.id === 'pig_frog' ? 0.05 : 0.09)) clip = wet && this.under && clips.dive ? 'dive' : wet && clips.swim ? 'swim' : this.run > 0 && clips.run ? 'run' : 'move'; else if (wet && clips.float) clip = 'float';
    life.play(this, clip);
    const k = clips[clip];
    const pace = clip === 'idle' || clip === 'float' ? 1 : clamp(this.v / ((k.speed ?? (this.id === 'american_alligator' ? 1.5 : 0.7)) * this.size), 0.3, this.id === 'american_alligator' && !wet ? 3.6 : 2.6);
    life.advance(this, (dt / k.seconds) * pace);
    return null;
  }

  /** Lily pads and floating mats carry a frog. */
  pads() {
    this.pad = 0;
    if (this.under || this.h > -0.1) return;
    const { land, life: { flora } } = this;
    const c = land.chunkAt(Math.floor((this.x + 256) / 32), Math.floor((this.z + 256) / 32));
    if (!c) return;
    this.pad = land.chunks[c.index].some((p) => p.float && Math.hypot(p.x * c.fx + c.ox - this.x, p.z * c.fz + c.oz - this.z) < flora.kinds[p.kind].wide * p.s * 0.62) ? 0.012 : 0;
  }

  fall(dt, way) {
    if (way !== null) this.yaw = turnTo(this.yaw, way, 2 * dt);
    this.vy -= 9.8 * dt;
    this.x += Math.sin(this.yaw) * this.v * dt;
    this.z += Math.cos(this.yaw) * this.v * dt;
    this.y += this.vy * dt;
    this.phase = clamp(0.55 + 0.4 * (this.t / this.span), 0, 0.97);
    this.pitch = damp(this.pitch, -this.vy * 0.16, 9, dt);
    this.land.clearOf(this, 0.05);
    this.h = this.land.height(this.x, this.z);
    this.pads();
    const floor = this.pad || Math.max(this.h, this.life.swims(this) ? -0.03 : -9);
    if (this.vy < 0 && this.y <= floor) {
      this.y = floor;
      this.state = 'free';
      this.v *= 0.25;
      this.vy = 0;
      this.on(this.swims ? 'plunge' : 'land');
    }
  }

  fly(dt, way, push, input) {
    const { hero, life, land } = this;
    const flap = input.held.second || this.up > 0;
    this.up = Math.max(0, (this.up ?? 0) - dt);
    this.h = land.height(this.x, this.z);
    const deep = this.h < hero.deepest + 0.04;
    const floor = Math.max(this.h, 0);
    const high = this.y - floor;
    let rise = flap ? 2.9 : -1.25;
    if (this.rest < 0.05 && !deep) rise = Math.min(rise, -0.6);
    if (deep && high < 1.3) rise = Math.max(rise, (1.3 - high) * 2); // no landing on deep water
    if (this.y > 42) rise = Math.min(rise, 0);
    this.vy = damp(this.vy, rise, 1.8, dt);
    // a tree top close by is a place to sit: steered at, the bird brakes and turns tighter, or it would circle it for ever
    this.treeIn = (this.treeIn ?? 0) - dt;
    if (this.treeIn <= 0) { this.treeIn = 0.35; this.tree = life.flora.perch(() => 0.5, this.x, this.z, 14); }
    const [tx, tz] = this.tree ? [this.tree.x - this.x, this.tree.z - this.z] : [0, 0];
    const gap = Math.hypot(tx, tz);
    const aimed = this.tree && way !== null && this.y - this.tree.y < (flap ? 0 : 3.5) && this.tree.y - this.y < 5 && Math.abs(around(way, Math.atan2(tx, tz))) < 0.7;
    const slow = aimed || (!flap && high < 3 && !deep);
    this.v = damp(this.v, slow ? 3.6 + (aimed ? gap * 0.25 : high) : hero.air * (0.82 + 0.18 * push), aimed ? 2.6 : 1.4, dt);
    const before = this.yaw;
    if (way !== null) this.yaw = turnTo(this.yaw, way, (aimed ? 2.6 : 1.35) * dt * (0.4 + 0.6 * push));
    const spin = around(before, this.yaw) / Math.max(dt, 0.001);
    this.roll = damp(this.roll, clamp(-spin * 0.62, -0.75, 0.75), 3.5, dt);
    this.pitch = damp(this.pitch, clamp(-this.vy * 0.13, -0.35, 0.3) - (slow ? 0.3 : 0), 3.5, dt);
    this.x += Math.sin(this.yaw) * this.v * dt;
    this.z += Math.cos(this.yaw) * this.v * dt;
    this.y += this.vy * dt;
    const beat = flap || slow || (deep && high < 1.6) || Math.sin(this.life.time * 0.8) > 0.55;
    life.play(this, beat ? 'move' : 'idle');
    life.advance(this, dt / life.herd.kinds[this.s.wings].head.clips[this.clip].seconds);
    if (beat && this.phase < this.lastBeat) this.on('flap');
    this.lastBeat = this.phase;
    if (this.tree && !flap && this.t > (this.leaves ?? 0) && Math.hypot(this.tree.x - this.x, this.tree.z - this.z) < 2.4 && Math.abs(this.tree.y - this.y) < 2.2) { this.perch = this.tree; this.settle(); return; }
    if (!flap && !deep && high < 0.35 && this.vy <= 0) { this.y = this.h; this.settle(); }
  }

  settle() {
    this.air = false;
    this.clip = 'idle';
    this.mix = 0;
    this.phase = 0;
    this.v = this.perch ? 0 : 1.2;
    this.vy = 0;
    this.on(this.perch ? 'perch' : 'land');
  }

  sit(dt) {
    const p = this.perch;
    this.x = damp(this.x, p.x, 8, dt);
    this.z = damp(this.z, p.z, 8, dt);
    this.y = damp(this.y, p.y - 0.05, 8, dt);
    this.h = this.land.height(this.x, this.z);
    this.pitch = damp(this.pitch, 0, 6, dt);
    this.roll = damp(this.roll, 0, 6, dt);
    this.v = 0;
    this.life.play(this, 'idle');
    this.life.advance(this, dt / this.life.herd.kinds[this.id].head.clips.idle.seconds);
    return null;
  }

  /** Bellow, croak, grunt, chirp or whistle. A butterfly has no voice: it dances. */
  call() {
    if (this.hero.flits) { if (!this.air) return false; this.callFor = 1; this.on('call'); return true; }
    if (this.state !== 'free' || this.air) return false;
    const clip = this.hero.call;
    this.state = 'call';
    this.t = 0;
    this.callFor = clip ? Math.min(4, this.life.length(this, clip)) : 1.6;
    if (clip) this.life.play(this, clip, 0, true); else this.life.play(this, 'idle');
    if (!this.hero.sea) this.under = false;
    this.on('call');
    return true;
  }

  sleep() { this.state = 'sleep'; this.v = 0; this.loading = false; this.life.play(this, this.life.has(this, 'float') && this.swims ? 'float' : 'idle'); }

  wake() { this.state = 'free'; this.grace = 3; }
}
