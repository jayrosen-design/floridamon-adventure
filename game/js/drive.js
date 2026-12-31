// An animal of the wild that a visitor leads: the same body, speed and hunger as before, but it goes where the stick says. For all animals that are not among the playable ones in heroes/.
import { around, clamp, damp, turnTo } from './util.js';

const TIRED = 0.04;
const BUSY = ['hunt', 'strike', 'eat', 'graze', 'dive', 'drink'];

/** Snails, urchins and jellyfish hardly move: there is nothing to lead. */
export const leads = (s) => Math.max(s.run ?? 0, s.fly ?? 0, s.wings || s.kind === 'bird' ? 1 : 0) > 0.055;

/** Takes up the ways of its kind again (ways/). Some have to walk to their tree first. */
export function goBack(life, c) {
  const to = c.s.way?.back?.(life, c);
  if (!to) return;
  c.drive = (dt) => { // eslint-disable-line no-param-reassign
    Object.assign(c, { state: 'go', goal: to });
    life.walker(c, dt);
    if (Math.hypot(to.x - c.x, to.z - c.z) < to.near || c.t < -20) { c.drive = null; to.done(); } // eslint-disable-line no-param-reassign
  };
}

export default class Drive {
  constructor(life, c) {
    Object.assign(this, { life, c, wind: 1, t: 0, prey: null, bloom: null, hand: { way: null, push: 0, tilt: 0, main: false, second: false, tap: false } });
    this.flits = c.s.kind === 'flit';
    this.fish = c.s.kind === 'fish';
    this.flies = this.flits || ['bird', 'hawk', 'soar'].includes(c.s.kind);
    this.lands = c.s.kind === 'bird' && c.s.zone[0] > -5; // the others only ever sit in trees
    Object.assign(c, { state: 'go', goal: null, prey: null, follow: null, lead: null, hunts: null, pace: 0, rest: 0, under: false, rise: undefined, drive: (dt) => this.step(dt) });
    if (c.den) c.air = false; // out of its burrow
    Object.assign(c, { tree: null, next: null, spot: null, seat: null, den: null, bound: false, perch: null, side: undefined });
    if (this.flies && !c.air && !this.lands) c.air = true;
    if (c.air) c.vy = 0; else if (!this.fish) c.y = life.level(c); // down from its stem or its log
  }

  /** It is wild again. */
  stop() {
    const { c, life } = this;
    if (this.prey) this.prey.glow = 0;
    Object.assign(c, { drive: null, pace: undefined, deep: undefined, state: 'idle', goal: null, prey: null, t: 2, roll: 0 });
    if (c.air && c.s.kind === 'bird') { life.takeOff(c); if (!c.s.way) life.settle(c); }
    if (c.s.kind === 'soar') Object.assign(c, { centre: { x: c.x, z: c.z }, alt: Math.max(c.alt, c.y) });
    if (c.s.kind === 'hawk') Object.assign(c, { home: life.twig(c.x, c.z).home });
    goBack(life, c);
  }

  get busy() { return BUSY.includes(this.c.state); }

  /** The nearest meal that it could take now, or the nearest flower. */
  look() {
    const { life, c } = this;
    const { s } = c;
    const far = this.reach;
    let [best, d] = [null, far];
    if (s.eats.size) {
      life.all.forEach((p) => {
        if (p === c || !p.alive || p.keep || !s.eats.has(p.young ? `${p.s.id}_young` : p.s.id)) return;
        const e = Math.hypot(p.x - c.x, p.z - c.z, (p.y - c.y) * (c.air ? 0.6 : 1));
        if (e < d && life.canReach(c, p)) { d = e; best = p; }
      });
      const real = life.all.reduce((n, p) => n + (p.many && Math.hypot(p.x - c.x, p.z - c.z) < far * 1.6 ? 1 : 0), 0);
      const one = real < 3 && life.crowd.near(c, d, s.eats); // or one of the many
      if (one && life.canReach(c, one.m)) best = life.crowd.free(one);
    }
    if (this.prey && this.prey !== best) this.prey.glow = 0;
    this.prey = best;
    if (best) best.glow = 1;
    this.bloom = !best && this.flits && s.over === 'flowers' ? life.blooms(c.x, c.z, 1.6)[0] ?? null : null;
  }

  get reach() {
    const { s, size } = this.c;
    if (this.flits) return 2.5;
    if (this.c.air) return s.kind === 'hawk' ? 9 : 16;
    return this.fish ? 1.2 + size + s.sight * 0.35 : 0.5 + (s.reach ?? 0.3) * size * 2.4 + Math.min(2, s.run * 0.25);
  }

  /** The big button. True when something came of it. */
  eat() {
    const { life, c, prey, bloom } = this;
    if (prey?.alive) {
      prey.glow = 0;
      if (this.flits) Object.assign(c, { state: 'hunt', prey, t: 2 });
      else if (c.s.kind === 'hawk') Object.assign(c, { state: 'hunt', prey, t: 3, tries: 2, past: false });
      else if (c.air) Object.assign(c, { state: 'dive', prey, t: 0, aim: null });
      else Object.assign(c, { state: 'hunt', prey, t: 1.7, aims: 0, pace: undefined });
      return true;
    }
    if (bloom) { Object.assign(c, { state: 'drink', goal: { ...bloom, bloom: true }, t: 5 }); return true; }
    if (c.s.grazes && !c.air && !life.swims(c)) { c.state = 'graze'; c.goal = null; life.play(c, 'eat', 0); c.t = Math.max(1.2, life.length(c, 'eat')); return true; }
    if (c.s.grazes && this.fish) { c.food = Math.min(1, c.food + 0.12); return true; }
    return false;
  }

  step(dt) {
    const { c, life, hand } = this;
    this.t -= dt;
    const quick = hand.second && hand.push > 0.1 && !this.flies && !(c.s.wet && life.swims(c));
    c.food = Math.max(0, c.food - dt * (quick ? 0.007 : 0.0035));
    this.wind = clamp(this.wind + dt * (quick ? -1 / 8 : 1 / 14)); // it cannot run for ever
    if (c.state === 'graze' && hand.push > 0.3) { c.state = 'go'; c.food = Math.min(1, c.food + 0.06); } // whoever walks on takes one mouthful along
    if (this.busy) { this.finish(dt); return; }
    c.state = 'go';
    if (this.t <= 0) { this.t = 0.15; this.look(); }
    if (hand.main) { hand.main = false; if (this.eat()) return; }
    if (c.air) this.fly(dt); else this.go(dt, quick);
  }

  /** What it does by itself once it has begun: the leap at its prey, the bite, a drink. */
  finish(dt) {
    const { c, life } = this;
    const { kind } = c.s;
    if (c.state === 'hunt' && !c.prey?.alive) { c.state = 'go'; return; }
    if (c.state === 'drink') {
      life.flit(c, dt);
      if (c.rest > 0) c.food = Math.min(1, c.food + dt * 0.12); else if (!c.goal || c.t <= 0) c.state = 'go';
    } else if (c.state === 'dive') { life.soar(c, dt, c); if (c.state === 'up') { c.state = 'go'; c.vy = 1.5; } } else if (c.state === 'hunt' && kind === 'hawk') { life.hawk(c, dt); if (c.state === 'go' || !c.air) { c.state = 'go'; c.air = true; } } else if (c.state === 'hunt' && this.flits) this.snatch(dt);
    else {
      if (c.state === 'hunt') life.chase(c, c);
      if (c.state === 'graze' && c.t <= 0) { c.state = 'go'; c.food = Math.min(1, c.food + 0.2); }
      c.pace = c.state === 'hunt' ? undefined : 0;
      if (this.fish) life.fish(c, dt); else if (kind === 'bird') life.bird(c, dt); else life.walker(c, dt);
    }
  }

  /** A dragonfly takes its prey out of the air. */
  snatch(dt) {
    const { c, life } = this;
    const { prey } = c;
    const [dx, dy, dz] = [prey.x - c.x, prey.y - c.y, prey.z - c.z];
    const d = Math.hypot(dx, dy, dz);
    c.yaw = turnTo(c.yaw, Math.atan2(dx, dz), 9 * dt);
    const k = Math.min(1, (c.s.run * dt) / Math.max(d, 0.01));
    c.x += dx * k; c.y += dy * k; c.z += dz * k;
    this.beat(dt, 'move');
    if (d < 0.12) { life.eaten(prey, c); c.food = Math.min(1, c.food + 0.4); life.on('catch', c, prey); c.state = 'go'; } else if (c.t <= 0) c.state = 'go';
  }

  /** On foot, on fins or on its belly. */
  go(dt, quick) {
    const { c, life, hand } = this;
    const { s } = c;
    const wet = !this.fish && life.swims(c);
    if (hand.tap) { // the second button, pressed once
      hand.tap = false;
      if (this.flies) { Object.assign(c, { air: true, vy: 2.6, v: Math.max(c.v, 3), clip: 'move', mix: 0 }); life.on('fly', c); return; }
      if (wet) c.under = !c.under;
    }
    if (!wet) c.under = false;
    const slow = (wet ? s.swim : s.walk) ?? s.walk;
    const fast = (wet ? s.dart : s.run) ?? s.run;
    const most = quick && this.wind > TIRED ? fast : Math.max(slow, Math.min(slow * 1.9, fast * 0.6));
    c.pace = hand.push * (wet && hand.push > 0.9 ? Math.max(most, fast * 0.55) : most) * (c.food <= 0 ? 0.5 : 1) * (this.fish ? c.size : 1);
    c.goal = hand.way !== null && hand.push > 0.05 ? { x: c.x + Math.sin(hand.way) * 4, z: c.z + Math.cos(hand.way) * 4 } : null;
    if (this.fish) c.deep = clamp((c.deep ?? 0.5) + (dt * hand.push * hand.tilt * Math.max(0.6, c.pace) * 1.6) / Math.max(0.5, -c.h)); // where it looks, up or down, it swims
    if (this.fish) life.fish(c, dt); else if (this.flies) life.bird(c, dt); else life.walker(c, dt);
  }

  beat(dt, clip) {
    const { c, life } = this;
    const { clips } = life.herd.kinds[c.s.wings ?? c.s.id].head;
    const name = clip === 'move' && clips.fly ? 'fly' : clips[clip] ? clip : 'idle';
    life.play(c, name);
    if (clips[name]) life.advance(c, dt / clips[name].seconds);
  }

  /** In the air: the second button climbs, letting go glides down. */
  fly(dt) {
    const { c, life, hand } = this;
    const { s } = c;
    const { land } = life;
    c.h = land.height(c.x, c.z);
    const floor = Math.max(c.h, 0);
    const high = c.y - floor;
    const small = this.flits;
    const cruise = small ? s.walk * 1.5 : s.kind === 'bird' ? s.fly ?? 8.5 : s.walk; // eslint-disable-line no-nested-ternary
    const settles = this.lands && c.h >= s.zone[0] - 0.05 && !hand.second;
    let v = small ? hand.push * cruise : cruise * (0.75 + 0.35 * hand.push);
    if (settles && high < 3) v = 1.8 + high * 1.6;
    c.v = damp(c.v, v, small ? 4 : 1.6, dt);
    let rise = hand.second ? 2.8 : -1.1;
    if (small) rise = hand.second ? 1.3 : -hand.tilt * 1.4 * hand.push; else if (!settles && !hand.second && high < 2.5) rise = (2.5 - high) * 1.5; // over deep water it holds its height
    if (small && high < 0.12) rise = Math.max(rise, 0.2);
    if (c.y > (small ? 9 : 45)) rise = Math.min(rise, 0);
    c.vy = damp(c.vy ?? 0, rise, small ? 5 : 2, dt);
    const before = c.yaw;
    if (hand.way !== null) c.yaw = turnTo(c.yaw, hand.way, (small ? 6 : 1.5) * dt * (0.4 + 0.6 * hand.push));
    const spin = around(before, c.yaw) / Math.max(dt, 0.001);
    c.roll = damp(c.roll, small ? 0 : clamp(-spin * 0.7, -0.8, 0.8), 4, dt);
    c.pitch = damp(c.pitch, small ? 0 : clamp(-c.vy * 0.12, -0.4, 0.4) - (settles && high < 3 ? 0.3 : 0), 4, dt);
    c.x += Math.sin(c.yaw) * c.v * dt;
    c.z += Math.cos(c.yaw) * c.v * dt;
    c.y = Math.max(floor + (small ? 0.06 : 0), c.y + c.vy * dt);
    if (high < 9) land.clearOf(c, small ? 0.05 : 0.3);
    this.beat(dt, small || hand.second || c.vy > -0.4 || (settles && high < 3) ? 'move' : 'idle');
    hand.tap = false;
    if (settles && high < 0.3 && c.vy <= 0) { Object.assign(c, { air: false, y: c.h, v: 0.6, vy: 0, clip: 'idle', mix: 0, roll: 0 }); if (c.h < 0) life.on('splash', c); }
  }

  /** What the three buttons say: [icon, word, { off, want, hidden }]. */
  buttons() {
    const { c, life } = this;
    const { s } = c;
    const food = Boolean(this.prey) || (s.grazes && (this.fish || (!c.air && !life.swims(c))));
    const none = !s.eats.size && !s.grazes && s.over !== 'flowers';
    const wet = s.wet && !this.fish && life.swims(c);
    const main = this.bloom || (this.flits && s.over === 'flowers') ? ['sip', 'Drink', { off: !this.bloom, want: Boolean(this.bloom) && c.food < 0.6 }] : [s.grazes && !this.prey ? 'leaf' : 'bite', s.grazes && !this.prey ? 'Graze' : 'Catch', { off: !food, want: Boolean(this.prey) && c.food < 0.6, hidden: none }];
    let second = this.fish ? ['run', 'Dash'] : ['run', 'Run'];
    if (this.flies) second = ['fly', c.air ? 'Climb' : 'Fly']; else if (wet) second = [c.under ? 'rise' : 'dive', c.under ? 'Rise' : 'Dive'];
    return { main, second, extra: ['call', 'Call', { hidden: false }] };
  }
}
