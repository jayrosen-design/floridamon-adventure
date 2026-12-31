// Plants that a caretaker sets: they join the plants of the land itself, so animals use them as they use all others. And the unwelcome ones, that shade the rest.
import { clamp, lerp } from '../util.js';
import { FLOWERS } from '../species.js';
import { TALL } from '../places/trees.js';
import { kindOf } from './catalogue.js';

const [CHUNK, HALF] = [32, 256];
const GROWS = 60; // seconds from a seedling to a full-grown plant
const SHADE = 2.5; // metres round an unwelcome plant where others lose their light

export default class Plants {
  constructor(w) { Object.assign(this, { w, regrow: [], heights: {} }); }

  /** The square of land a spot belongs to, and the spot in it. Beyond the edge the land is a mirror image. */
  square(x, z) {
    const c = this.w.land.chunkAt(Math.floor((x + HALF) / CHUNK), Math.floor((z + HALF) / CHUNK));
    return c && { index: c.index, x: (x - c.ox) * c.fx, z: (z - c.oz) * c.fz, fx: c.fx, fz: c.fz };
  }

  /** The ground this kind already grows on here, from low to high. */
  span(kind) {
    this.heights[kind] ??= (() => {
      const { land } = this.w;
      const list = land.chunks.flatMap((c) => c.filter((p) => p.kind === kind && !p.set).map((p) => land.height(p.x, p.z))).sort((a, b) => a - b);
      return list.length ? [list[Math.floor(list.length * 0.02)] - 0.12, list[Math.floor((list.length - 1) * 0.98)] + 0.12] : [-0.3, 9];
    })();
    return this.heights[kind];
  }

  fits(k, x, z) {
    const { land, place } = this.w;
    const h = land.height(x, z);
    const [lo, hi] = this.span(kindOf(place, k.native));
    if (k.spreads) return h < -0.15 || 'It floats, so it needs water.';
    if (h < lo) return h < 0 ? 'The water is too deep for it here.' : 'The ground is too low and wet for it here.';
    if (h > hi) return hi < 0.02 ? 'It needs to stand in water.' : 'The ground is too high and dry for it here.';
    if (place.homes && /coral/.test(k.native) && land.matAt(x, z) < 0.45) return 'Corals need hard rock to hold on to.';
    if (place.homes && /turtle_grass/.test(k.native) && land.matAt(x, z) > 0.55) return 'Its roots need sand, not rock.';
    return true;
  }

  /** One more plant for the land. share: how much of its full size it has. */
  add(native, x, z, yaw, to, share) {
    const { land, place, rnd } = this.w;
    const kind = kindOf(place, native);
    const rule = place.plants[kind];
    const h = land.height(x, z);
    const q = this.square(x, z);
    const big = rule.gap > 4 || TALL[rule.id] > 3;
    let full = (Array.isArray(rule.size) ? rule.size[1] : rule.size?.(h)[1] ?? 1) * to;
    if (TALL[rule.id] && !rule.size) full = to;
    if (rule.flow) full = Math.min(full, 0.12 - h * 1.1); // ribbons that end at the surface
    const p = { kind, x: q.x, y: 0, z: q.z, s: 0, turn: rule.flow ? rule.flow(q.x, q.z) : yaw, tone: rnd(), float: Boolean(rule.float), set: true };
    const e = { index: q.index, p, h, full, big, native: rule.id, solid: big ? [q.x, q.z, 0] : null };
    land.chunks[q.index].push(p);
    if (big) land.solids[q.index].push(e.solid);
    this.size(e, share);
    return e;
  }

  size(e, share) {
    const { p, h, full, big } = e;
    p.s = full * lerp(0.12, 1, share);
    p.y = p.float ? 0.004 : h - (big ? 0.12 : 0.03) * p.s;
    if (big) { e.solid[2] = 0.32 * Math.min(p.s, 1.2); this.w.flora.at = { x: 1e9, z: 1e9 }; } // eslint-disable-line no-param-reassign
  }

  drop(e) {
    const { land } = this.w;
    const out = (list, v) => { const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); };
    out(land.chunks[e.index], e.p);
    if (e.big) { out(land.solids[e.index], e.solid); this.w.flora.at = { x: 1e9, z: 1e9 }; }
  }

  put(t) {
    const { k } = t;
    if (k.native) t.plants = [this.add(k.native, t.x, t.z, t.yaw, k.to, t.grown)]; // eslint-disable-line no-param-reassign
    if (k.weed) t.shade = this.below(t); // eslint-disable-line no-param-reassign
    if (k.spreads) for (let i = t.wide ?? 0; i > 0; i -= 1) this.spread(t);
  }

  /** The low native plants round an unwelcome one, with the size they had. */
  below(t) {
    const { land, flora, place } = this.w;
    const out = [];
    for (let j = -1; j <= 1; j += 1) {
      for (let i = -1; i <= 1; i += 1) {
        const c = land.chunkAt(Math.floor((t.x + HALF) / CHUNK) + i, Math.floor((t.z + HALF) / CHUNK) + j);
        if (c) land.chunks[c.index].forEach((p) => { const k = flora.kinds[p.kind]; if (!p.set && !p.under && !place.plants[p.kind].float && k.top * p.s < 2.2 && Math.hypot(p.x * c.fx + c.ox - t.x, p.z * c.fz + c.oz - t.z) < SHADE) { p.under = true; out.push({ p, s: p.s }); } }); // eslint-disable-line no-param-reassign
      }
    }
    return out;
  }

  /** One more floating rosette beside the others. */
  spread(t) {
    const { land, rnd } = this.w;
    const at = land.find(rnd, t.x, t.z, 0.25, 0.4 + 0.28 * Math.sqrt(t.plants.length), (h) => h < -0.12, 8);
    if (at) t.plants.push(this.add(t.k.native, at.x, at.z, rnd() * 6.28, 1, 0.8));
  }

  /** Taken out: the plant goes, and what it kept in the dark grows back. */
  take(t) {
    t.plants?.forEach((e) => this.drop(e));
    const kept = t.shade?.filter(({ p, s }) => p.s < s * 0.85) ?? [];
    t.shade?.forEach((q) => { this.regrow.push({ ...q, from: q.p.s, t: 0 }); });
    return kept.length;
  }

  update(t, dt) {
    const { w } = this;
    const before = t.grown;
    t.grown = Math.min(1, t.grown + dt / GROWS); // eslint-disable-line no-param-reassign
    const step = Math.floor(t.grown * 90) !== Math.floor(before * 90);
    if (t.plants && step) this.size(t.plants[0], t.grown);
    if (t.shade && step) t.shade.forEach(({ p, s }) => { p.s = s * lerp(1, 0.3, t.grown); }); // eslint-disable-line no-param-reassign
    if (!t.plants && Math.floor(t.grown * 12) !== Math.floor(before * 12)) { t.s = lerp(0.35, 1, t.grown); w.stale = true; } // eslint-disable-line no-param-reassign
    if (t.k.spreads && t.plants.length < 24) { t.next = (t.next ?? 5) - dt; if (t.next <= 0) { t.next = 5; this.spread(t); t.wide = t.plants.length - 1; } } // eslint-disable-line no-param-reassign
    if (before < 1 && t.grown >= 1) {
      if (t.k.weed) { w.tell('spread', t, null, `The ${t.name} has spread, and the plants under it lose their light.`); return; }
      w.count('grown', t.id);
      const feeds = FLOWERS.includes(t.k.native) ? ' Butterflies that pass can drink from it.' : '';
      w.tell('grown', t, null, t.id === 'starter_burrow' ? 'The starter burrow is ready. A gopher tortoise can move in and dig on.' : `The ${t.name} is full grown.${feeds}`);
    }
  }

  /** What had been shaded gets its old size back in half a minute. */
  heal(dt) {
    this.regrow = this.regrow.filter((q) => {
      q.t += dt / 30; // eslint-disable-line no-param-reassign
      q.p.s = lerp(q.from, q.s, clamp(q.t)); // eslint-disable-line no-param-reassign
      if (q.t >= 1) { q.p.s = q.s; delete q.p.under; } // eslint-disable-line no-param-reassign
      return q.t < 1;
    });
  }

  close() { this.heal(1e9); }
}
