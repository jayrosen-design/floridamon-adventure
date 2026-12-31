// One thumb anywhere moves the animal. A second finger or the right mouse button looks around. Two buttons act, and both can be held. Keys and gamepads work too.
import { clamp } from './util.js';

const REACH = 58; // pixels from the resting point to the ring
const FULL = 46; // pixels to full speed: less is a slow, quiet walk
const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', KeyQ: 'lookLeft', KeyE: 'lookRight', KeyC: 'slow' };
const ACTS = { Space: 'main', ShiftLeft: 'second', ShiftRight: 'second', KeyF: 'extra', Enter: 'extra' };

export default class Input {
  constructor(surface, stick, buttons) {
    this.surface = surface;
    this.stick = stick;
    this.knob = stick.firstElementChild;
    this.on = false;
    this.down = new Set();
    this.held = { main: false, second: false, extra: false };
    this.hit = { main: false, second: false, extra: false }; // pressed since the last frame
    this.move = null; // the finger that moves
    this.look = null; // the finger that turns the view
    this.turned = 0;
    this.tilted = 0;
    this.pads = {};
    this.roams = false; // a visitor looks round with the mouse or the right thumb, and taps what it sees
    this.zoomed = 0;
    this.onTap = () => {};
    this.onPause = () => {};
    this.onTouch = () => {};

    surface.addEventListener('pointerdown', (e) => this.press(e));
    surface.addEventListener('pointermove', (e) => this.drag(e));
    ['pointerup', 'pointercancel'].forEach((n) => window.addEventListener(n, (e) => this.lift(e)));
    surface.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false }); // a long press must stay a thumb that moves, not a menu or a magnifier
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    surface.addEventListener('wheel', (e) => { if (!this.on) return; e.preventDefault(); this.zoomed += clamp(e.deltaY, -120, 120) * 0.0016; }, { passive: false });
    Object.entries(buttons).forEach(([act, el]) => {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } this.act(act, true); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => el.addEventListener(n, () => this.act(act, false)));
      el.addEventListener('contextmenu', (e) => e.preventDefault());
      el.addEventListener('click', (e) => { if (e.detail === 0) { this.act(act, true); this.act(act, false); } }); // a click made by a keyboard or a screen reader
    });
    window.addEventListener('keydown', (e) => {
      if (!this.on) return;
      if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); this.onPause(); return; }
      if (e.target.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return;
      if (e.target.matches?.('select')) return;
      if (e.target.closest?.('input, [role=toolbar]') && (e.code.startsWith('Arrow') || e.code === 'Space')) return; // these keys belong to the slider or the tools
      if (ACTS[e.code]) { e.preventDefault(); if (!e.repeat) this.act(ACTS[e.code], true); this.onTouch('keys'); } else if (KEYS[e.code]) { e.preventDefault(); this.down.add(KEYS[e.code]); this.onTouch('keys'); }
    });
    window.addEventListener('keyup', (e) => { this.down.delete(KEYS[e.code]); if (ACTS[e.code]) this.act(ACTS[e.code], false); });
    window.addEventListener('blur', () => { this.down.clear(); Object.keys(this.held).forEach((k) => { this.held[k] = false; }); });
  }

  act(name, on) {
    if (on && !this.on) return;
    if (on && !this.held[name]) this.hit[name] = true;
    this.held[name] = on;
  }

  /** A key that went down or up on the phone of free roam, or null when all are up. */
  key(code, down) { if (!code) this.down.clear(); else if (down && this.on) this.down.add(KEYS[code]); else this.down.delete(KEYS[code]); }

  /** Turns the view as a finger on the phone does, in shares of the phone's height. */
  pull(x, y) { this.turned -= x * 3; this.tilted += y * 2.5; }

  /** True once for every press. */
  took(name) { const h = this.hit[name]; this.hit[name] = false; return h; }

  release() {
    this.down.clear();
    this.move = null;
    this.look = null;
    this.pinch = null;
    this.stick.hidden = true;
    Object.keys(this.held).forEach((k) => { this.held[k] = false; this.hit[k] = false; });
  }

  press(e) {
    if (!this.on) return;
    e.preventDefault();
    document.activeElement?.blur?.();
    try { this.surface.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ }
    this.onTouch(e.pointerType);
    const looks = this.roams && (e.pointerType === 'mouse' || e.clientX > window.innerWidth * 0.4);
    if (this.roams) this.tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
    if (looks && this.look) this.pinch = { id: e.pointerId, x: e.clientX, y: e.clientY };
    else if (e.button === 2 || looks || (this.move && !this.look)) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    else if (!this.move) {
      this.move = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
      this.show();
    }
  }

  drag(e) {
    if (!this.move && !this.look && this.on && e.buttons) this.press(e); // the finger was lost and is back
    else if (this.pinch && [this.look?.id, this.pinch.id].includes(e.pointerId)) { // two fingers: nearer or further
      const [a, b] = this.pinch.id === e.pointerId ? [this.pinch, this.look] : [this.look, this.pinch];
      const before = Math.hypot(a.x - b.x, a.y - b.y);
      Object.assign(a, { x: e.clientX, y: e.clientY });
      this.zoomed += Math.log(Math.max(before, 9) / Math.max(Math.hypot(a.x - b.x, a.y - b.y), 9));
    } else if (this.look?.id === e.pointerId) {
      this.turned -= (e.clientX - this.look.x) * 0.006;
      this.tilted += (e.clientY - this.look.y) * 0.005;
      this.look.x = e.clientX;
      this.look.y = e.clientY;
    } else if (this.move?.id === e.pointerId) {
      const m = this.move;
      m.x = e.clientX;
      m.y = e.clientY;
      // the resting point follows a thumb that wanders off
      const d = Math.hypot(m.x - m.x0, m.y - m.y0);
      if (d > REACH * 1.25) { const k = 1 - (REACH * 1.25) / d; m.x0 += (m.x - m.x0) * k; m.y0 += (m.y - m.y0) * k; }
      this.show();
    }
  }

  lift(e) {
    const { tap } = this;
    if (tap?.id === e.pointerId) { this.tap = null; if (this.on && e.type === 'pointerup' && e.timeStamp - tap.t < 400 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 9) this.onTap(e.clientX, e.clientY); }
    if (this.pinch?.id === e.pointerId) this.pinch = null;
    if (this.look?.id === e.pointerId) { this.look = this.pinch ?? null; this.pinch = null; }
    if (this.move?.id === e.pointerId) { this.move = null; this.stick.hidden = true; }
  }

  show() {
    const m = this.move;
    this.stick.hidden = false;
    this.stick.style.transform = `translate(${m.x0}px, ${m.y0}px)`;
    const [dx, dy] = [m.x - m.x0, m.y - m.y0];
    const k = Math.min(1, REACH / (Math.hypot(dx, dy) || 1));
    this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  }

  /** Where to go, as right and forward in view, and how far the view was turned by hand. */
  read(dt) {
    let x = 0;
    let y = 0;
    if (this.move) {
      const [dx, dy] = [this.move.x - this.move.x0, this.move.y - this.move.y0];
      const d = Math.hypot(dx, dy);
      const k = d < 6 ? 0 : clamp((d - 4) / (FULL - 4), 0.12, 1) / d;
      x = dx * k;
      y = -dy * k;
    }
    const { down } = this;
    const slow = down.has('slow') ? 0.35 : 1;
    x += ((down.has('right') ? 1 : 0) - (down.has('left') ? 1 : 0)) * slow;
    y += ((down.has('up') ? 1 : 0) - (down.has('down') ? 1 : 0)) * slow;
    let turn = this.turned - ((down.has('lookRight') ? 1 : 0) - (down.has('lookLeft') ? 1 : 0)) * dt * 2.2;
    let tilt = this.tilted;
    this.turned = 0;
    this.tilted = 0;
    const zoom = this.zoomed;
    this.zoomed = 0;
    let pad = null;
    try { pad = [...navigator.getGamepads()].find((p) => p?.connected); } catch { /* not allowed here */ }
    if (pad) {
      const dead = (v) => (Math.abs(v) < 0.16 ? 0 : v);
      x += dead(pad.axes[0]);
      y -= dead(pad.axes[1]);
      turn -= dead(pad.axes[2] ?? 0) * dt * 2.6;
      tilt += dead(pad.axes[3] ?? 0) * dt * 1.4;
      [['main', 0], ['second', 1], ['extra', 2]].forEach(([act, i]) => { const now = Boolean(pad.buttons[i]?.pressed); if (now !== Boolean(this.pads[act])) this.act(act, now); this.pads[act] = now; });
    }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y, turn, tilt, zoom, manual: Boolean(this.look) };
  }
}
