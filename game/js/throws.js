// What a photographer throws in free roam: food that may bring an animal closer, or a pine cone that makes one look up or run. It always lands beside an animal, never on it.
import * as THREE from 'three';
import { Build, solid } from './props.js';
import Things from './things.js';
import { inText, turnTo } from './util.js';

const REACH = 22; // metres a grown-up throws something light
const STARTLES = 2.6; // metres from the spot: who is closer goes away
const HEARS = 8; // and up to here larger ones look up
const CALM = ['idle', 'go', 'graze', 'eat', 'sleep'];
const COAST = ['reef', 'canaveral', 'mangrove', 'marsh'];

export default class Throws {
  constructor(game, roam, garden) { Object.assign(this, { game, roam, garden, flying: null, looking: [], body: null }); }

  /** What can be thrown here: the food of the tray that fits in a hand, and one thing that only makes a noise. */
  static list(place) {
    const food = Things.list(place).filter((k) => k.group === 'food' && k.id !== 'mullet').map((k) => ({ id: k.id, name: k.name, food: true, bad: k.bad }));
    return [{ id: 'nudge', name: COAST.includes(place.id) ? 'Shell' : 'Pine cone', food: false }, ...food];
  }

  shape() {
    if (this.body) return this.body;
    const { view } = this.game;
    const b = new Build();
    b.add(new THREE.SphereGeometry(0.045, 7, 5), [0.24, 0.15, 0.08], new THREE.Matrix4().makeScale(1, 1.35, 1));
    [0.4, 2.5, 4.6].forEach((a) => b.add(new THREE.SphereGeometry(0.02, 5, 4), [0.36, 0.24, 0.13], new THREE.Matrix4().makeTranslation(Math.sin(a) * 0.04, 0.01, Math.cos(a) * 0.04)));
    this.body = solid(b.done(), { group: view.scene, casters: view.dark, view });
    return this.body;
  }

  /** Where it will land: where the lens looks, but in reach of an arm and beside every animal. */
  spot() {
    const { roam, game: { g, view: { camera, land } } } = this;
    const eye = camera.position;
    const at = roam.ray(0.5, 0.5, REACH);
    const way = camera.getWorldDirection(new THREE.Vector3());
    const flat = Math.hypot(way.x, way.z) || 1;
    const p = at ? { x: at.x, z: at.z } : { x: eye.x + (way.x / flat) * REACH * 0.8, z: eye.z + (way.z / flat) * REACH * 0.8 };
    for (let tries = 0; tries < 6; tries += 1) {
      const c = g.life.all.find((a) => a.alive && !a.air && Math.hypot(a.x - p.x, a.z - p.z) < this.clear(a));
      if (!c) break;
      const away = Math.atan2(p.x - c.x || eye.x - c.x, p.z - c.z || eye.z - c.z);
      const far = this.clear(c) + 0.05;
      p.x = c.x + Math.sin(away) * far;
      p.z = c.z + Math.cos(away) * far;
    }
    return { ...p, y: Math.max(land.height(p.x, p.z), deep(this) ? -99 : g.life.sea(p.x, p.z)) };
  }

  /** How far from the middle of an animal something may land. */
  clear(c) { return this.roam.long(c) * 0.6 + 0.35; }

  /** Throws, or gives the reason why not. */
  toss(item) {
    if (this.flying) return 'Wait until it has landed.';
    const { game: { view: { camera } }, garden: { things } } = this;
    const to = this.spot();
    if (item.food) { const fits = things.fits(item.id, to.x, to.z); if (fits !== true) return fits; }
    const from = camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(0.6).add(camera.position);
    from.y -= 0.25;
    const far = Math.hypot(to.x - from.x, to.z - from.z);
    this.flying = { item, from, to, t: 0, long: (0.45 + far * 0.045) * (deep(this) ? 2.4 : 1), high: deep(this) ? 0.2 : 0.4 + far * 0.13 };
    return true;
  }

  update(dt) {
    const { flying: f } = this;
    if (f) {
      const { mesh, show } = this.shape();
      f.t += dt / f.long;
      const k = Math.min(1, f.t);
      mesh.position.set(f.from.x + (f.to.x - f.from.x) * k, f.from.y + (f.to.y - f.from.y) * k + Math.sin(Math.PI * k) * f.high, f.from.z + (f.to.z - f.from.z) * k);
      mesh.rotation.set(f.t * 9, f.t * 5, 0);
      show(true);
      if (k === 1) { if (f.item.food) show(false); this.flying = null; this.lands(f); }
    }
    this.looking = this.looking.filter((l) => {
      const { c } = l;
      l.left -= dt; // eslint-disable-line no-param-reassign
      const goes = l.left > 0 && c.alive && c.state === 'idle';
      if (goes) c.yaw = turnTo(c.yaw, Math.atan2(l.x - c.x, l.z - c.z), 2 * dt); else if (c.does === l.does) c.does = null;
      return goes;
    });
  }

  lands({ item, to }) {
    const { game: { g, sound, effects }, garden, roam } = this;
    const wet = g.life.land.height(to.x, to.z) < g.life.sea(to.x, to.z) - 0.02;
    if (item.food) { garden.things.put(item.id, to.x, to.z, Math.random() * 6.283); garden.save(); }
    if (wet && !roam.below) effects.splash(to.x, to.y, to.z, 0.16, 6);
    if (wet) sound.splash(0.1); else sound.burst({ from: 900, to: 300, long: 0.12, loud: 0.3 });
    if (!item.food) this.startle(to);
  }

  /** Close ones go away, larger ones further off look up. Nobody is hurt. */
  startle(at) {
    const { life } = this.game.g;
    let some = 0;
    life.alarm = { x: at.x, z: at.z, r: STARTLES, t: 0.6 };
    life.all.forEach((c) => {
      const far = Math.hypot(c.x - at.x, c.z - at.z);
      if (!c.alive || c.air || far > HEARS) return;
      if (far < STARTLES && !c.s.fearless && !(c.own && c.drive)) { if (CALM.includes(c.state)) { life.flee(c, at); some += 1; } return; }
      const long = this.roam.long(c);
      if (long < 0.25 || far > STARTLES + long * 3 || !CALM.includes(c.state) || c.s.kind === 'soar') return;
      const does = long > 0.8 ? 'Annoyed by what fell beside it' : 'Listening to what fell beside it';
      Object.assign(c, { state: 'idle', goal: null, prey: null, t: 2.6, does });
      life.on('call', c);
      this.looking.push({ c, does, left: 2.6, x: at.x, z: at.z });
      some += 1;
    });
    this.stirred = some;
  }

  /** What to say about a throw. */
  words(item) { return item.food ? `${item.name}: whoever is hungry and near may come. Never feed wild animals in real life.` : `The ${inText(item.name)} lands beside them, never on them.`; }

  close() { this.body?.show(false); this.flying = null; this.looking.forEach(({ c, does }) => { if (c.does === does) c.does = null; }); this.looking = []; } // eslint-disable-line no-param-reassign
}

/** Whether the visitor is under water, where everything falls slowly. */
function deep({ roam }) { return roam.below; }
