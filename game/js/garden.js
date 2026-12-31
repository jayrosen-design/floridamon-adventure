// The caretaker's side of free roam: choosing a thing from the tray, putting it where the visitor looks, and taking it away. The things themselves live in things.js. What stands in a place is still there at the next visit.
import * as THREE from 'three';
import { $, make } from './dom.js';
import Things from './things.js';

const GROUPS = { plants: 'Plants', food: 'Food', helps: 'Help', strange: 'Does not belong here', boats: 'Boats' };
const LOUD = ['saved', 'hurt', 'caught', 'lost', 'gone', 'hatch', 'free', 'sick']; // always said, not only the first time
const v = new THREE.Vector3();

export default class Garden {
  constructor(game, store) {
    Object.assign(this, { game, store, things: null, hand: null, shown: null, group: 'plants', told: new Set() });
    $('thingGroups').addEventListener('change', (e) => { this.group = e.target.value; this.list(); });
    $('thingList').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) this.pick(b.dataset.id); });
    $('thingClear').addEventListener('click', () => this.clear());
    $('thingOff').addEventListener('click', () => this.show(null));
    $('thingTake').addEventListener('click', () => { const t = this.shown; this.show(null); this.things.take(t); this.save(); });
  }

  open() {
    const { view, g } = this.game;
    this.things = new Things(view, g.place, g.seed);
    view.scene.add(this.things.group);
    view.dark.add(this.things.casters);
    view.extras.push(this.things.group);
    this.things.life = g.life;
    this.things.on = (what, { thing, animal, say }) => this.heard(what, thing, animal, say);
    this.told.clear();
    const old = this.store.get(g.place.id);
    if (old) this.things.restore(old);
    $('thingGroups').replaceChildren(make('legend', { textContent: 'Kind', className: 'unseen' }), ...Object.keys(GROUPS).filter((k) => this.offers(k).length).map((k) => make('label', {}, make('input', { type: 'radio', name: 'group', value: k, checked: k === 'plants' }), make('span', { textContent: GROUPS[k] }))));
    this.group = 'plants';
    this.list();
  }

  close() {
    if (!this.things) return;
    this.save();
    this.hand = null;
    this.show(null);
    this.things.group.removeFromParent();
    this.things.casters.removeFromParent();
    this.things.close();
    this.things = null;
  }

  save() { const { things, tally } = this.things.state(); this.store.set(this.things.place.id, things.length ? { things, tally } : null); }

  offers(group) { return Things.list(this.game.g.place).filter((k) => k.group === group); }

  list() {
    $('thingList').replaceChildren(...this.offers(this.group).map((k) => make('li', {}, make('button', { type: 'button' }, make('b', { textContent: k.name }), make('small', { textContent: k.about }))))); // eslint-disable-line max-len
    this.offers(this.group).forEach((k, i) => { $('thingList').children[i].firstChild.dataset.id = k.id; });
    this.sure(false);
  }

  /** Everything away, after asking once. */
  clear() {
    if (!this.asks) { this.sure(true); return; }
    [...this.things.all].forEach((t) => this.things.take(t));
    this.sure(false);
    this.save();
  }

  sure(asks) { this.asks = asks; const b = $('thingClear'); b.hidden = !this.things?.all.length; b.textContent = asks ? 'Really take everything away?' : 'Take everything away'; }

  heard(what, thing, animal, say) {
    const { ui, g, view } = this.game;
    if (!say) return;
    g.roam?.note(say, animal?.s?.id ?? null);
    const key = `${what} ${thing?.id}`;
    const at = animal ?? thing;
    const near = at && Math.hypot(at.x - view.camera.position.x, at.z - view.camera.position.z) < 45;
    if (g.mode === 'roam' && !this.hand && (LOUD.includes(what) || (near && !this.told.has(key)))) ui.hint(say, { long: 5200 });
    this.told.add(key);
  }

  // ---- in the hand ----
  pick(id) {
    const k = this.offers(this.group).find((o) => o.id === id);
    this.hand = { k, yaw: Math.random() * 6.283, x: 0, z: 0, why: '' };
    this.show(null);
    this.onPick();
    this.game.ui.hint(k.does, { long: 6500 });
  }

  /** Where the ray through a spot of the picture meets the ground or the water. */
  spot(x, y) {
    const { camera, land } = this.game.view;
    const eye = camera.position;
    v.set(x * 2 - 1, 1 - y * 2, 0.5).unproject(camera).sub(eye).normalize();
    const over = eye.y > 0;
    for (let d = 0.4, step = 0.1; d < 90; d += step) {
      const [px, py, pz] = [eye.x + v.x * d, eye.y + v.y * d, eye.z + v.z * d];
      if (py < Math.max(land.height(px, pz), over ? 0 : -99)) return { x: px, z: pz, far: d };
      step = Math.max(0.04, d * 0.02);
    }
    return null;
  }

  aim(at) {
    const { hand } = this;
    hand.at = at;
    hand.why = at ? this.things.fits(hand.k.id, at.x, at.z) : 'Look at the ground.';
  }

  put(at = this.hand.at) {
    this.aim(at);
    const { hand, game: { ui, sound } } = this;
    if (hand.why !== true) { ui.hint(hand.why, { long: 3200 }); return; }
    this.things.put(hand.k.id, at.x, at.z, hand.yaw);
    hand.yaw = Math.random() * 6.283;
    sound.chime(0);
    this.save();
  }

  /** The thing at a spot of the picture. */
  find(x, y) {
    const { camera } = this.game.view;
    const tall = Math.tan((camera.fov * Math.PI) / 360) * 2;
    let [best, score] = [null, 0.03];
    this.things.all.forEach((t) => {
      const high = (t.k.top ?? 1) * 0.5;
      const d = camera.position.distanceTo(v.set(t.x, t.y + high, t.z));
      if (d > 80) return;
      v.project(camera);
      if (v.z > 1) return;
      const off = Math.hypot((v.x * 0.5 + 0.5 - x) * camera.aspect, 0.5 - v.y * 0.5 - y) - Math.min(0.25, Math.max(high, t.k.long ?? 0.4) / (d * tall));
      if (off < score) { score = off; best = t; }
    });
    return best;
  }

  /** The card of a thing, or none. */
  show(t) {
    this.shown = t;
    $('thing').hidden = !t;
    if (!t) return;
    $('thingName').textContent = t.k.name;
    $('thingDoes').textContent = `${t.k.about} ${t.k.does}`;
    $('thingFrom').replaceChildren(...t.k.sources.slice(0, 2).map((href) => make('a', { href, target: '_blank', rel: 'noopener', textContent: new URL(href).hostname.replace('www.', '') })));
  }

  update(dt, time, hour) {
    const { things, game: { g } } = this;
    things.update(dt, time, hour, g.life);
    if (this.shown && !things.all.includes(this.shown)) this.show(null);
    this.clock = (this.clock ?? 0) - dt;
    if (this.hand) this.hand.at = this.spot(0.5, 0.56);
    if (this.clock <= 0) { this.clock = 0.2; if (this.hand) this.aim(this.hand.at); }
    this.saved = (this.saved ?? 30) - dt;
    if (this.saved <= 0) { this.saved = 30; this.save(); }
  }
}
