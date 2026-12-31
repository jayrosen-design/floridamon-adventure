// Free roam: an invisible visitor in a living place. No animal notices it. It flies where it likes, follows one animal, and can live on as that animal and let it go again.
// Animals among the playable ones get their whole game (heroes/), all others are led by drive.js. Whoever was led keeps its food, its size and its day.
import * as THREE from 'three';
import Drive, { goBack, leads } from './drive.js';
import { HEROES } from './heroes.js';
import { U } from './light.js';
import Player from './player.js';
import Story from './story.js';
import { clamp, damp, inText } from './util.js';

const EDGE = 236; // metres from the middle of a place to where the visitor turns back
const HIGH = 60;
const v = new THREE.Vector3();

/** What stands where the player stands, so that the place lives round the visitor. Nobody sees, hears or smells it. */
export const ghost = ({ x, z, yaw = 0 }) => ({ ghost: true, id: '', s: null, alive: false, x, y: 0, z, h: 0, yaw, look: yaw, v: 0, size: 1, seen: 0, grace: 9, hearts: 3, food: 1, rest: 1, flash: 0, reachable: 0, state: 'free', swims: false, near: { all: 0.85, soar: 1 }, hero: { back: 2.4, push: 0, alone: true }, update() {} });

export default class Roam {
  constructor(game, tale, heard) {
    const { g, view, follow } = game;
    Object.assign(this, { game, tale, heard, life: g.life, land: view.land, follow, camera: view.camera, eye: new THREE.Vector3(), go: new THREE.Vector3(), way: 0, tilt: 0.1, zoom: 1, since: 0, pushed: 0, clock: 0 });
    Object.assign(this, { chosen: null, lead: null, mind: null, minds: [], aim: null, sight: 0, pace: 'usual', kind: null, notes: [], count: { caught: 0 } });
    this.ghost = g.player.ghost ? g.player : ghost(g.player);
    this.body = { perch: null };
  }

  /** Begins at the edge of the water or under it, at the height of a person's eyes. */
  begin() {
    const { ghost: p, eye, land } = this;
    const h = land.height(p.x, p.z);
    const [x, z] = [p.x - Math.sin(p.yaw) * 5, p.z - Math.cos(p.yaw) * 5];
    eye.set(x, h < -2.5 ? -2 : Math.max(land.height(x, z), 0) + 1.8, z);
    land.clearOf(eye, 0.4);
    this.way = p.yaw;
    this.below = eye.y < 0;
  }

  /** Goes on from where the camera is. */
  stay() {
    const { camera, eye } = this;
    eye.copy(camera.position);
    camera.getWorldDirection(v);
    this.way = Math.atan2(v.x, v.z);
    this.tilt = Math.asin(clamp(-v.y, -1, 1));
    this.below = eye.y < 0;
    this.go.set(0, 0, 0);
  }

  // ---- the eye ----
  /** One step. Returns whether the eye is under water. */
  update(dt, look, input) {
    const { life, ghost: p } = this;
    this.since += dt;
    this.heed();
    this.zoom = clamp(this.zoom * Math.exp(look.zoom ?? 0), 0.4, 6);
    if (this.chosen && !this.lead) {
      this.pushed = Math.hypot(look.x, look.y) > 0.3 ? this.pushed + dt : 0;
      if (this.pushed > 0.15) this.choose(null); // the visitor walks away
      else if (input.held.main) this.zoom = Math.max(0.4, this.zoom * Math.exp(-dt * 1.2)); else if (input.held.second) this.zoom = Math.min(6, this.zoom * Math.exp(dt * 1.2));
    }
    const under = this.chosen ? this.beside(dt, look) : this.fly(dt, look, this.hands ? {} : input.held);
    p.look = this.chosen ? this.follow.view : this.way;
    p.yaw = p.look;
    p.h = this.land.height(p.x, p.z);
    p.y = under ? this.camera.position.y : Math.max(p.h, 0);
    p.hero.back = clamp(Math.hypot(p.x - this.camera.position.x, p.z - this.camera.position.z), 1.6, 8);
    p.hero.sea = p.h < -1.5;
    this.minds.forEach((m) => { if (m !== this.mind) { const { c } = m; Object.assign(m.p, { x: c.x, y: c.y, z: c.z, h: c.h, yaw: c.yaw, v: c.v, air: c.air, under: c.under, alive: c.alive }); } }); // its young still know their mother
    this.clock -= dt;
    if (this.clock <= 0) { this.clock = 0.25; this.aim = this.chosen ? null : this.find(0.5, 0.5, 0.16); }
    life.crowd.view = p.look;
    return under;
  }

  /** Through the air and the water, along the way it looks. */
  fly(dt, look, held) {
    const { eye, go, land, life, camera, ghost: p } = this;
    this.way += look.turn;
    this.tilt = clamp(this.tilt + look.tilt, -1.3, 1.45);
    const [s, c, down] = [Math.sin(this.way), Math.cos(this.way), Math.sin(this.tilt)];
    const flat = Math.cos(this.tilt);
    const ground = land.height(eye.x, eye.z);
    const speed = this.below ? 2.2 : Math.min(14, 2 + 0.4 * Math.max(0, eye.y - Math.max(ground, 0)));
    v.set((s * flat * look.y - c * look.x) * speed, (-down * look.y + ((held.main ? 1 : 0) - (held.second ? 1 : 0)) * 0.7) * speed, (c * flat * look.y + s * look.x) * speed);
    go.lerp(v, 1 - Math.exp(-dt * 6));
    eye.addScaledVector(go, dt);
    eye.x = clamp(eye.x, -EDGE, EDGE);
    eye.z = clamp(eye.z, -EDGE, EDGE);
    const h = land.height(eye.x, eye.z);
    if (eye.y - h < 9) land.clearOf(eye, 0.25);
    const sea = life.sea(eye.x, eye.z);
    eye.y = clamp(eye.y, h + 0.12, HIGH);
    // through the skin of the water at once: half in, half out would cut the picture
    if (Math.abs(eye.y - sea) < 0.1 && h < sea - 0.1) eye.y = sea + (go.y < -0.02 || (this.below && go.y < 0.02) ? -0.1 : 0.1);
    this.below = eye.y < sea && h < sea - 0.1;
    camera.position.copy(eye);
    camera.lookAt(eye.x + s * flat, eye.y - down, eye.z + c * flat);
    camera.fov = damp(camera.fov, camera.aspect < 0.8 ? 68 : 58, 4, dt);
    U.uGap.value.set(eye.x, eye.y, eye.z, 0);
    // the middle of the life round it is what it looks at
    let far = 3;
    if (this.sight) far = Math.min(this.sight, 45); // or what a long lens looks at
    else while (far < 26 && eye.y - down * far > Math.max(land.height(eye.x + s * flat * far, eye.z + c * flat * far), this.below ? -99 : 0)) far += 1.5;
    p.x = damp(p.x, eye.x + s * flat * far, 5, dt);
    p.z = damp(p.z, eye.z + c * flat * far, 5, dt);
    return this.below;
  }

  /** Near the chosen animal, wherever it goes. */
  beside(dt, look) {
    const { chosen: c, body, ghost: p, life, follow } = this;
    const { head } = life.herd.kinds[c.s.id];
    const long = Math.max(...head.size) * c.size;
    const back = clamp(long * 2.3 + 0.14, 0.3, 9) * this.zoom;
    body.hero = { back, far: back * (c.s.wings ? 1.5 : 1.15), up: back * 0.34, high: back * 0.3, look: c.s.kind === 'fish' ? 0 : head.high * 0.55 * c.size, gap: clamp(back * 0.09, 0.03, 0.3), hold: clamp(this.since / 1.5, 0.12, 1), loose: !this.lead };
    Object.assign(body, { x: c.x, y: c.y, z: c.z, yaw: c.yaw, v: this.lead ? c.v : 0, air: c.air, under: c.y < -0.25 && (c.s.kind === 'fish' || c.under), state: c.state });
    Object.assign(p, { x: c.x, z: c.z });
    return follow.update(dt, body, look, life);
  }

  // ---- choosing ----
  known(c) { return Boolean(this.game.guide[c.s.id] && this.life.herd.kinds[c.s.id] && !c.stuff); }

  name(c) { return `${c.young ? 'Young ' : ''}${c.young ? inText(this.game.guide[c.s.id].name) : this.game.guide[c.s.id].name}`; }

  /** The animal at a spot of the picture (shares of its width and height), or the nearest to it within slack (share of the height). */
  find(x, y, slack = 0.045) {
    const { camera, life } = this;
    const { aspect } = camera;
    const tall = Math.tan((camera.fov * Math.PI) / 360) * 2;
    let [best, score] = [null, slack];
    const test = (a, long, one) => {
      const d = camera.position.distanceTo(v.set(a.x, a.y, a.z));
      if (d > 130 || long / d < 0.004 * tall) return;
      v.y += long * 0.15;
      v.project(camera);
      if (v.z > 1) return;
      const off = Math.max(0, Math.hypot((v.x * 0.5 + 0.5 - x) * aspect, 0.5 - v.y * 0.5 - y) - (0.45 * long) / (d * tall)) + d * 0.0002;
      if (off < score) { score = off; best = one; }
    };
    life.all.forEach((c) => { if (c.alive && this.known(c)) test(c, this.long(c), { c }); });
    life.crowd.bands.forEach((band) => { if (band.on) band.list.forEach((m) => { if (m.out <= 0 && m.show > 0.5) test(m, band.long * m.size, { m, band }); }); });
    return best;
  }

  /** Where the ray through a spot of the picture meets the ground or the water. */
  ray(x, y, most = 90) {
    const { camera, land } = this;
    const eye = camera.position;
    v.set(x * 2 - 1, 1 - y * 2, 0.5).unproject(camera).sub(eye).normalize();
    const over = eye.y > 0;
    for (let d = 0.4, step = 0.1; d < most; d += step) {
      const [px, py, pz] = [eye.x + v.x * d, eye.y + v.y * d, eye.z + v.z * d];
      if (py < Math.max(land.height(px, pz), over ? 0 : -99)) return { x: px, z: pz, far: d };
      step = Math.max(0.04, d * 0.02);
    }
    return null;
  }

  long(c) { return Math.max(...this.life.herd.kinds[c.air && c.s.wings ? c.s.wings : c.s.id].head.size) * c.size; }

  /** Follows an animal: { c }, or { m, band } for one of the many, which becomes an animal of its own. */
  choose(one) {
    const { life, follow, camera, game, chosen: old } = this;
    if (old) { if (!old.safe && !old.mind) old.own = false; if (old.many) old.many.out = 40; }
    this.chosen = null;
    if (!one) { if (old) this.stay(); return; }
    const c = one.c ?? life.crowd.free(one);
    if (one.m) {
      one.m.out = 1e9; // its place among the many stays free
      if (one.m.air) { life.takeOff(c); c.y = one.m.y; c.v = 7; }
    }
    c.own = true;
    c.shown = life.time;
    Object.assign(this, { chosen: c, since: old ? 0.6 : 0, zoom: 1, pushed: 0 });
    camera.getWorldDirection(v);
    if (!old) { follow.at.copy(camera.position).addScaledVector(v, 2); Object.assign(follow, { new: false, near: 1, air: c.air ? 1 : 0, sunk: c.y < -0.25 ? 1 : 0, below: this.below, tilt: 0 }); }
    follow.view = Math.atan2(c.x - camera.position.x, c.z - camera.position.z);
    follow.free = 0;
    const { id } = c.s;
    if (game.meet(id)) { game.ui.hint(`New in your field guide: ${inText(this.name(c))}.`, { long: 3000 }); game.sound.chime(1); } else game.ui.hint(null);
  }

  /** Takes the visitor to where something happens. */
  show() {
    const { life, camera } = this;
    const worth = (c) => {
      const act = { hunt: 6, dive: 7, strike: 7, flee: 4, eat: 5, graze: 2, fly: 2, sleep: -2 }[c.state] ?? 0;
      const d = Math.hypot(c.x - camera.position.x, c.z - camera.position.z);
      return act + (c.does ? 4 : 0) + Math.min(4, this.long(c) * 2) - d / 30 - (c.shown && life.time - c.shown < 100 ? 9 : 0) - (c.s.kind === 'flit' ? 1.5 : 0);
    };
    let best = null;
    life.all.forEach((c) => { if (c.alive && this.known(c) && c !== this.chosen) { const k = worth(c); if (!best || k > best.k) best = { c, k }; } });
    if (best) this.choose({ c: best.c });
    return best?.c ?? null;
  }

  /** What an animal is doing, in a few words. */
  does(c) {
    const { guide } = this.game;
    const prey = c.prey?.s && guide[c.prey.s.id];
    if (c.does) return c.does;
    if (['hunt', 'dive', 'strike'].includes(c.state)) return prey ? `Hunting: ${inText(prey.name)}` : 'Hunting';
    const said = { eat: 'Eating', graze: 'Feeding on plants', sleep: 'Asleep', flee: 'Getting away', fly: 'Flying', drink: 'Drinking nectar' }[c.state];
    if (said) return said;
    if (c.rest > 0) return 'Sitting still';
    if (c.follow) return 'Staying close to its family';
    if (c.food < 0.35) return 'Hungry and looking for food';
    return c.state === 'go' || c.v > 0.1 ? 'On its way' : 'Resting';
  }

  /** Nothing can catch it any more, until the visitor takes the hand away. */
  protect(c, on) { Object.assign(c, { safe: on, keep: on, own: true }); if (c.mind) c.mind.p.safe = on; }

  // ---- what happens ----
  /** Told by the game what happened near by. */
  saw(what, c, other) {
    if (what !== 'catch' || !other?.s) return;
    other.by = c; // eslint-disable-line no-param-reassign
    c.meals = (c.meals ?? 0) + 1; // eslint-disable-line no-param-reassign
    this.count.caught += 1;
    if (this.known(c) && this.known(other)) this.note(`${this.name(c)} caught ${this.name(other).toLowerCase() === this.name(c).toLowerCase() ? 'another' : `a ${inText(this.game.guide[other.s.id].name)}`}`.replace(/ a ([aeiou])/i, ' an $1'), c.s.id);
  }

  /** One line for the notes. The same line again only counts up. */
  note(text, id = null) {
    const { notes, game: { g } } = this;
    const same = notes.find((n) => n.text === text);
    if (same) { same.n += 1; same.hour = g.hour; notes.splice(notes.indexOf(same), 1); notes.unshift(same); } else notes.unshift({ text, id, n: 1, hour: g.hour });
    if (notes.length > 40) notes.pop();
    this.news = true;
  }

  /** The chosen animal may be gone. */
  heed() {
    const { chosen: c, game } = this;
    if (!c || (c.alive && this.life.all.includes(c))) return;
    const led = Boolean(this.lead);
    const name = inText(this.name(c));
    const line = c.by ? `The ${inText(this.name(c.by))} caught the ${name}${led ? '. You are a visitor again.' : ' you followed.'}` : `The ${name} is gone.`;
    this.lead = null;
    if (c.many) c.many.out = 40;
    this.chosen = null;
    this.stay();
    if (led) this.onGone?.();
    game.ui.hint(line, { bad: led, long: 6000 });
  }

  // ---- being an animal ----
  /** 'full' for its whole game, 'lead' for walking, eating and fleeing as it, null for those that hardly move. */
  can(c) {
    if (!c.young && !c.mate && this.game.g.place.animals.includes(c.s.id)) return 'full';
    return leads(c.s) && !c.follow ? 'lead' : null;
  }

  be() {
    const { chosen: c } = this;
    const how = c && this.can(c);
    if (how === 'full') this.live(c); else if (how) { this.lead = new Drive(this.life, c); c.own = true; this.zoom = 1; this.since = 0.6; this.follow.view = c.yaw; }
    return how;
  }

  /** What the stick and the buttons mean for the animal that is led. Before life.js moves it. */
  steer(look, input) {
    const { lead, follow: { view, tilt }, life } = this;
    if (!lead) return;
    const push = Math.hypot(look.x, look.y);
    const { hand } = lead;
    Object.assign(hand, { push, tilt, way: push > 0.02 ? Math.atan2(Math.sin(view) * look.y - Math.cos(view) * look.x, Math.cos(view) * look.y + Math.sin(view) * look.x) : null, second: input.held.second });
    if (input.took('main')) hand.main = true;
    if (input.took('second')) hand.tap = true;
    if (input.took('extra')) life.on('call', lead.c);
  }

  /** Lives on as a playable animal: its own day begins, or goes on where it was left. */
  live(c) {
    const { game, life } = this;
    const { g } = game;
    const i = life.all.indexOf(c);
    if (i >= 0) life.all.splice(i, 1);
    if (c.mind) {
      const { p } = c.mind;
      const { air } = c;
      Object.assign(p, { x: c.x, y: c.y, z: c.z, h: c.h, yaw: c.yaw, food: clamp(c.food, 0.05, 1), air, perch: null, state: p.hero.sea ? p.state : 'free', alive: true, grace: 2, clip: air ? 'move' : 'idle', mix: 0 });
    } else c.mind = this.awake(c, 1);
    this.mind = c.mind;
    if (!this.minds.includes(c.mind)) this.minds.push(c.mind);
    const { p, story, day } = c.mind;
    p.safe = c.safe;
    p.on = this.heard;
    life.all.forEach((h) => { if (h.prey === c) h.prey = p; if (h.lead === c) h.lead = null; }); // eslint-disable-line no-param-reassign
    Object.assign(g, { player: p, story, day, animal: p.id, mode: 'play', night: null, dying: 0, diary: null });
    Object.assign(life.hunt, { day, wait: life.hunt.rest(p) });
    this.chosen = null;
    this.onLive?.();
  }

  /** A player in the body of a wild animal, with a day of its own. */
  awake(c, day) {
    const { life, game: { g } } = this;
    const before = new Set(life.all);
    const { size } = HEROES[c.s.id];
    const p = new Player(c.s.id, life, { x: c.x, z: c.z, yaw: c.yaw });
    Object.assign(p, { x: c.x, y: c.y, z: c.z, h: c.h, yaw: c.yaw, size: clamp(c.size, size * 0.85, size * 1.15), tone: c.tone, food: clamp(c.food, 0.2, 1), grace: 2 });
    p.reachable = p.size * p.hero.thick;
    if (c.air) Object.assign(p, { air: true, perch: null, clip: 'move', v: Math.max(c.v, 1), vy: 0 });
    p.on = this.heard;
    const story = new Story(p, life, day, g.seed);
    story.on = this.tale;
    return { p, c, story, day, kin: life.all.filter((k) => !before.has(k)) };
  }

  /** The night is over: the same animal, one day older, in the same world. */
  morning() {
    const { mind, life, game: { g } } = this;
    const { p, c } = mind;
    p.hero.leaves?.(p);
    life.all = life.all.filter((k) => !mind.kin.includes(k) && k.kin !== p && k !== mind.story.mate); // its young are born again with the new day
    Object.assign(c, { x: p.x, y: p.y, z: p.z, h: p.h, yaw: p.yaw, food: Math.max(0.35, p.food - 0.2), air: false, size: p.size });
    const { hearts } = p;
    Object.assign(mind, this.awake(c, mind.day + 1));
    mind.p.hearts = Math.min(3, hearts + 1);
    mind.p.safe = c.safe;
    g.hour = mind.p.hero.begins?.[g.place.id] ?? mind.p.hero.begin;
    Object.assign(g, { player: mind.p, story: mind.story, day: mind.day, night: null, wake: true, blink: 1 });
    life.hunt.day = mind.day;
  }

  /** The animal goes on by itself, from here and as hungry as it is, and the visitor stays with it. */
  release() {
    const { life, game: { g }, lead, mind } = this;
    if (lead) { lead.stop(); this.lead = null; this.pushed = -0.5; return lead.c; }
    if (!mind) return null;
    const { p, c } = mind;
    p.hero.gone?.(p, this.game);
    Object.assign(c, { x: p.x, y: p.y, z: p.z, h: p.h, yaw: p.yaw, pitch: 0, roll: 0, bend: 0, v: p.v, size: p.size, tone: p.tone, food: p.food, air: p.air, under: p.under, clip: 'idle', old: null, mix: 0, state: 'idle', t: 2, goal: null, prey: null, follow: null, lead: null, pace: undefined, hunts: null, rest: 0, alive: true, own: true, glow: 0 });
    if (p.target) p.target.glow = 0;
    p.jaws = null;
    p.hero.leaves?.(p);
    p.on = () => {};
    const load = life.all.filter((k) => k.state === 'held'); // what it carried, it eats
    if (load.length) { life.all = life.all.filter((k) => !load.includes(k)); p.fish = null; c.food = Math.min(1, c.food + 0.4); }
    life.all.forEach((k) => { if (k.keep && !k.safe && !k.kin) k.kin = p; }); // eslint-disable-line no-param-reassign
    if (c.s.kind === 'soar') Object.assign(c, { air: true, y: Math.max(c.y, 2), centre: { x: c.x, z: c.z } }); else if (c.s.kind === 'flit') c.air = true; else if (c.s.kind === 'bird' && (c.air || p.perch)) life.takeOff(c);
    Object.assign(c, { tree: null, spot: null, seat: null, den: null, perch: null });
    goBack(life, c);
    life.all.push(c);
    life.all.forEach((h) => { if (h.prey === p) h.prey = c; }); // eslint-disable-line no-param-reassign
    this.mind = null;
    this.back();
    this.choose({ c });
    this.since = 1.5;
    this.follow.view = c.yaw;
    return c;
  }

  /** The game itself goes back to watching. */
  back() {
    const { game: { g }, ghost: p } = this;
    Object.assign(p, { x: g.player.x, z: g.player.z });
    Object.assign(g, { player: p, story: null, night: null, dying: 0, mode: 'roam' });
    this.stay();
  }

  /** The animal the visitor was is dead. */
  lost() {
    const { mind, life } = this;
    const { p, c } = mind;
    p.hero.leaves?.(p);
    c.alive = false;
    this.minds.splice(this.minds.indexOf(mind), 1);
    this.mind = null;
    const f = life.byId[p.id];
    if (f) f.plenty = Math.max(0.3, f.plenty - 0.05);
    this.back();
    return { id: p.id, ...p.end };
  }

  /** What an ordinary day becomes when its player only wants to watch. */
  adopt(p, story, day) {
    const c = this.life.add(p.s, p.x, p.z, { size: p.size, yaw: p.yaw });
    this.life.all.splice(this.life.all.indexOf(c), 1);
    c.mind = { p, c, story, day, kin: [] };
    this.minds.push(c.mind);
    this.mind = c.mind;
    return this.release();
  }

  // ---- the sky ----
  /** Game hours for each second, when the usual pace is this. */
  hours(usual = 1 / 27) { return { stop: 0, usual, quick: 1 / 4 }[this.pace]; }

  /** Weather that stays, or null for weather as it comes. */
  weather(kind) { this.kind = kind; const { weather } = this.game.g; if (kind) weather.set(kind, 60); else weather.left = 20; }
}
