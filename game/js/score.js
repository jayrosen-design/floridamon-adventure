// The soundtrack: which song plays when, and how one gives way to the next.
// Songs are streamed, not held in memory. Each file begins where its loop begins, and its last LAP seconds belong over its own beginning again.
import { clamp } from './util.js';

const LAP = 4;
const LOUD = { home: 0.32, hunted: 0.36, storm: 0.24, rest: 0.32, night: 0.18 }; // all others 0.2: in the wild the real voices come first
const FADE = { hunted: 1.2, storm: 5, night: 8 }; // seconds, all others 3
const ROUNDS = 2; // after so many the song of a place falls silent for a while, and only the place itself is heard
const REST = 80;
const EMPTY = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
const HOME = ['title', 'select', 'map'];

/** The song for this moment, or null for none. now: { mode, place, night 0-1, rain 0-1, danger 0-1, photo, done }, was: the song until now, calm: seconds since the last danger. */
export function choose(now, was = null, calm = 99) {
  const { mode, place, night, rain, danger, photo, done } = now;
  if (HOME.includes(mode)) return 'home';
  if (mode === 'report') return done ? 'rest' : null;
  if (mode !== 'play' && mode !== 'roam') return was; // paused, or a book is open
  if (mode === 'play' && (danger > 0.35 || (was === 'hunted' && calm < 7))) return 'hunted';
  if (photo) return 'photo';
  if (rain > (was === 'storm' ? 0.12 : 0.4)) return 'storm';
  if (night > (was === 'night' ? 0.4 : 0.7)) return 'night';
  return mode === 'roam' ? 'roam' : place.song ?? place.id;
}

export default class Score {
  constructor(on) { Object.assign(this, { on, name: null, parts: [], calm: 99, rounds: 0, rest: 0 }); }

  /** Within a tap or a key press, because phones let players start only then. Three are enough: one plays, one fades, one gets ready. */
  open(ctx, out) {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.bus.connect(out);
    this.parts = [0, 1, 2].map(() => {
      const el = new Audio(EMPTY);
      const node = ctx.createGain();
      node.gain.value = 0;
      ctx.createMediaElementSource(el).connect(node).connect(this.bus);
      el.play().catch(() => {});
      return { el, node, name: null, up: false, at: 0, fade: 1, top: 0 };
    });
  }

  /** How loud a player is now, on a curve that keeps the sum of two songs even. */
  level({ up, at, fade, top }) { const k = clamp((this.ctx.currentTime - at) / fade); return top * (up ? Math.sin((k * Math.PI) / 2) : Math.cos((k * Math.PI) / 2)); }

  turn(part, up, fade, top) {
    const { gain } = part.node;
    const at = this.ctx.currentTime;
    Object.assign(part, { up, at, fade, top });
    gain.cancelScheduledValues(at);
    gain.setValueCurveAtTime(Float32Array.from({ length: 33 }, (_, i) => top * (up ? Math.sin((i / 64) * Math.PI) : Math.cos((i / 64) * Math.PI))), at, fade);
  }

  /** Starts a song on the quietest player and fades out the one before, which can be the same song. */
  start(name, fade) {
    const old = this.now;
    const [part] = this.parts.filter((p) => p !== old).sort((a, b) => this.level(a) - this.level(b));
    if (part.name !== name) { part.name = name; part.el.src = `data/music/${name}.mp3`; }
    part.el.currentTime = 0;
    part.el.play().catch(() => {});
    this.end(fade);
    this.turn(part, true, fade, LOUD[name] ?? 0.2);
    this.now = part;
  }

  end(fade) { if (this.now) this.turn(this.now, false, fade, this.level(this.now)); this.now = null; }

  /** Four times a second, whether the game moves or rests. */
  tend(dt, now) {
    if (this.ctx?.state !== 'running') return;
    this.bus.gain.setTargetAtTime(now.mode === 'paused' ? 0.45 : 1, this.ctx.currentTime, 0.4);
    this.calm = now.danger > 0.12 ? 0 : this.calm + dt;
    const name = this.on ? choose(now, this.name, this.calm) : null;
    this.parts.forEach((p) => { if (!p.up && !p.el.paused && this.ctx.currentTime > p.at + p.fade) p.el.pause(); });
    if (name !== this.name) {
      Object.assign(this, { name, rounds: 0, rest: 0 });
      if (name) this.start(name, FADE[name] ?? 3); else this.end(3);
      return;
    }
    if (this.rest > 0) { this.rest -= dt; if (this.rest <= 0) this.start(name, 3); return; }
    const { el } = this.now ?? {};
    if (!el || name === 'rest' || !(el.duration > LAP * 2)) return; // the song of the evening ends by itself
    const left = el.duration - LAP - el.currentTime;
    if (left > 0.5 || this.next) return;
    this.rounds += 1;
    if (this.rounds >= ROUNDS && !HOME.includes(now.mode) && name !== 'hunted') { this.end(LAP); Object.assign(this, { rounds: 0, rest: REST }); return; }
    const { now: part } = this;
    this.next = setTimeout(() => { this.next = null; if (this.now === part) this.start(name, LAP); }, Math.max(0, left * 1000));
  }

  /** While nobody looks at the page. */
  hush(on) { this.parts.forEach((p) => { if (on) p.el.pause(); else if (p === this.now) p.el.play().catch(() => {}); }); }
}
