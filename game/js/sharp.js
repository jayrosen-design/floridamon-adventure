// How sharp the picture is: fewer pixels while frames take too long, more once there is room again.
const LEAST = 0.55;

export default class Sharp {
  constructor() { Object.assign(this, { scale: 1, slow: 0, n: 0, calm: 0, wait: 9000, up: 1e9, first: null, full: false }); }

  /** Takes the time of a frame in ms and returns the share of width and height to draw. */
  next(ms) {
    if (ms > 200 || this.full) return this.scale; // more than 200 is a break, not a slow frame
    this.up += ms;
    if (ms > 25) { this.slow += ms; this.n += 1; } else { this.slow = Math.max(0, this.slow - ms * 0.7); if (!this.slow) this.n = 0; }
    this.calm = ms < 21 ? this.calm + ms : 0;
    if (this.slow > 900) this.less(this.slow / this.n);
    // a step up that was too much is not tried again so soon
    if (this.calm > this.wait && this.scale < 1) { this.scale = Math.min(1, this.scale + 0.08); this.calm = 0; this.up = 0; this.first = null; }
    return this.scale;
  }

  less(ms) {
    Object.assign(this, { slow: 0, n: 0, calm: 0 });
    this.first ??= ms;
    if (this.scale > LEAST) {
      if (this.up < 20000) { this.wait *= 2; this.up = 1e9; }
      this.scale = Math.max(LEAST, this.scale - 0.12);
    } else if (ms > this.first * 0.85) { this.scale = 1; this.full = true; } // pixels are not what takes so long: a slow processor, or a screen with 30 pictures a second
  }
}
