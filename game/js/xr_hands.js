// What the hands do in a headset: controllers, bare hands, and simple pointers that only know "select". All of it ends in the same stick and buttons as on the page.
import * as THREE from 'three';
import { around, clamp } from './util.js';
import { heading, pitch } from './xr_look.js';

const DEAD = 0.18; // a stick at rest is never quite still
const REACH = 0.08; // metres a pinched hand is drawn away for full speed
const JOINTS = 25;
const [origin, way, point, turned] = Array.from({ length: 4 }, () => new THREE.Vector3());
const q = new THREE.Quaternion();
const flat = new THREE.Plane(new THREE.Vector3(0, 1, 0));

export default class Hands {
  constructor(xr) {
    this.xr = xr;
    this.sources = new Map(); // what is known of each input source from frame to frame
    this.move = { x: 0, y: 0 };
    this.hits = new Map();
    this.bare = false; // hands without controllers
    const paint = (color) => new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true });
    this.beads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xe6efeb }), JOINTS * 2 + 4); // hands and controllers, where the room cannot be seen
    this.rays = Array.from({ length: 2 }, () => {
      const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0022, 1, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.5), paint(0xf6faf7));
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.007, 12, 8), paint(0xffce3a));
      Object.assign(ray, { renderOrder: 110, visible: false });
      Object.assign(dot, { renderOrder: 111, visible: false });
      return { ray, dot };
    });
    this.beads.frustumCulled = false;
    this.beads.count = 0;
    xr.group.add(this.beads, ...this.rays.flatMap(({ ray, dot }) => [ray, dot]));
    this.down = (e) => {
      if (!this.simple(e.inputSource)) return;
      const s = this.of(e.inputSource);
      this.point(s, e.frame); // some pointers only come into being with the press
      this.press(s, 'main', true);
    };
    this.up = (e) => { const s = this.sources.get(e.inputSource); if (s && this.simple(e.inputSource)) this.lift(s, 'main'); };
  }

  /** A source that has neither buttons nor joints to read: a look, a tap on the glass, a pinch that the headset itself has seen. */
  simple(source) { return !source.hand && source.gamepad?.mapping !== 'xr-standard' && !(source.targetRayMode === 'transient-pointer' && this.bare); }

  of(source) {
    if (!this.sources.has(source)) this.sources.set(source, { source, held: new Set(), acts: {} });
    return this.sources.get(source);
  }

  /** Where it is, which way it points, and what of the panels it meets. */
  point(s, frame) {
    const { space, panel } = this.xr;
    const { source } = s;
    const ray = frame.getPose(source.targetRaySpace, space);
    s.ray = ray ? { from: new THREE.Vector3().copy(ray.transform.position), way: new THREE.Vector3(0, 0, -1).applyQuaternion(q.copy(ray.transform.orientation)) } : null;
    s.grip = source.gripSpace ? frame.getPose(source.gripSpace, space)?.transform.position ?? null : null;
    s.over = s.ray ? panel.under(s.ray) : null;
  }

  /** Reads everything once in a frame. */
  read(frame) {
    const { session, paged, inside } = this.xr;
    Object.assign(this.move, { x: 0, y: 0 });
    if (!session || paged) return; // there the page itself is touched
    if (this.session !== session) { this.session = session; session.addEventListener('selectstart', this.down); session.addEventListener('selectend', this.up); }
    const now = [...session.inputSources];
    this.sources.forEach((s, source) => { if (!now.includes(source)) { this.drop(s); this.sources.delete(source); } });
    this.bare = now.some((s) => s.hand) && !now.some((s) => s.gamepad?.mapping === 'xr-standard' && !s.hand);
    let bead = 0;
    const put = (at, r) => { if (bead < this.beads.instanceMatrix.count) { this.beads.setMatrixAt(bead, new THREE.Matrix4().makeScale(r, r, r).setPosition(at)); bead += 1; } };
    now.forEach((source) => {
      const s = this.of(source);
      this.point(s, frame);
      if (source.hand) this.hand(s, frame, inside ? put : () => {});
      else if (source.gamepad?.mapping === 'xr-standard') {
        this.pad(s, now);
        if (inside && s.grip) { put(point.copy(s.grip), 0.022); if (s.ray) put(point.copy(s.ray.from), 0.012); }
      } else this.pull(s);
    });
    this.beads.count = bead;
    this.beads.instanceMatrix.needsUpdate = true;
    this.show();
  }

  // ---- controllers ----
  pad(s, now) {
    const { source } = s;
    const { axes, buttons } = source.gamepad;
    const at = axes.length > 2 ? 2 : 0; // a stick, or a touch pad on old controllers
    const dead = (v) => (Math.abs(v) < DEAD ? 0 : v);
    const [x, y] = [dead(axes[at] ?? 0), dead(axes[at + 1] ?? 0)];
    const turns = source.handedness === 'right' && now.some((o) => o.handedness === 'left' && o.gamepad?.mapping === 'xr-standard');
    if (turns) {
      if (Math.abs(x) > 0.7 && !s.round) { s.round = true; this.xr.round(-Math.sign(x)); } else if (Math.abs(x) < 0.4) s.round = false;
      if (!this.xr.inside) this.xr.size = clamp(this.xr.size * (1 - y * this.xr.dt), 0.4, 3);
    } else { this.move.x += x; this.move.y -= y; }
    ['main', 'second', null, null, 'extra', 'pause'].forEach((act, i) => { if (act) this.set(s, act, Boolean(buttons[i]?.pressed)); });
  }

  // ---- bare hands ----
  hand(s, frame, put) {
    const { space, head } = this.xr;
    const { hand, handedness } = s.source;
    const left = handedness === 'left';
    const at = (name) => { const joint = hand.get(name); const pose = joint && frame.getJointPose(joint, space); return pose || null; };
    const [thumb, index, middle, wrist] = ['thumb-tip', 'index-finger-tip', 'middle-finger-tip', 'wrist'].map(at);
    if (!thumb || !index || !wrist) { this.drop(s); return; }
    hand.forEach((joint) => { const pose = frame.getJointPose(joint, space); if (pose) put(point.copy(pose.transform.position), Math.max(0.004, pose.radius ?? 0.008)); });
    this.touch(s, point.copy(index.transform.position));
    const pinch = (key, finger) => {
      const far = finger ? point.copy(finger.transform.position).distanceTo(thumb.transform.position) : 1;
      return s.acts[key] ? far < 0.040 : far < 0.020; // it lets go later than it takes hold, so that it does not flutter
    };
    // the palm before the eyes for half a second: pause. Headsets keep a pinch in this pose for themselves, so it does nothing here
    turned.set(0, -1, 0).applyQuaternion(q.copy(wrist.transform.orientation));
    way.copy(head.position).sub(wrist.transform.position);
    const shows = way.length() < 0.7 && turned.dot(way.normalize()) > 0.75;
    s.palm = shows && this.xr.live ? (s.palm ?? 0) + this.xr.dt : 0;
    if (s.palm > 0.5) { s.palm = 0; this.xr.pause(); }
    if (shows) { this.drop(s); return; }
    const [first, second] = [pinch('main', index), pinch('second', middle)];
    const [act, less] = left ? ['stick', 'extra'] : ['main', 'second'];
    // a pinch is one finger: the first that meets the thumb counts
    const one = first && !s.acts.second;
    if (one && !s.acts.main && left && !s.over?.button && !this.xr.placing) s.from = { at: point.copy(index.transform.position).clone(), view: this.xr.head.quaternion.clone() };
    if (!one) s.from = null;
    if (s.from) this.drag(s.from, index.transform.position);
    s.acts.main = one;
    s.acts.second = second && !one;
    if (act === 'main' || !s.from) this.set(s, 'main', one);
    this.set(s, less, s.acts.second);
  }

  /** The tip of a finger that goes through a panel presses what is there. */
  touch(s, tip) {
    const { panel } = this.xr;
    if (s.touched) { if (!panel.near(tip, 0.03)) { panel.press(s.touched, false); s.touched = null; } return; }
    const hit = panel.near(tip, 0.012);
    if (hit?.button && s.before) { s.touched = hit.button; panel.press(hit.button, true); }
    s.before = !hit && Boolean(panel.near(tip, 0.12)); // it has to come from the front
  }

  /** A hand that holds on and is drawn away steers like a stick: to the front or up is forward. */
  drag({ at, view }, now) {
    point.copy(now).sub(at);
    way.set(0, 0, -1).applyQuaternion(view).setY(0).normalize();
    const [front, side] = [point.dot(way) + point.y, -point.x * way.z + point.z * way.x];
    const far = Math.hypot(front, side);
    if (far < 0.012) return;
    const k = Math.min(1, far / REACH) / far;
    this.move.x += side * k;
    this.move.y += front * k;
  }

  // ---- simple pointers ----
  /** Held and drawn away it steers, held still by a look it walks where the wearer looks. A short press is the big button. */
  pull(s) {
    if (!s.pulls) return;
    s.pulls.time += this.xr.dt;
    const at = s.grip ? point.copy(s.grip) : s.ray && point.copy(s.ray.from).addScaledVector(s.ray.way, 0.5);
    if (!at) return;
    s.pulls.at ??= at.clone();
    if (s.source.targetRayMode === 'gaze') { if (s.pulls.time > 0.35) { s.pulls.steers = true; this.move.y = 1; } return; }
    if (at.distanceTo(s.pulls.at) > 0.025) s.pulls.steers = true;
    if (s.pulls.steers) this.drag({ at: s.pulls.at, view: this.xr.head.quaternion }, at.clone());
  }

  // ---- from fingers to deeds ----
  /** Something is pressed or not: only the change counts. */
  set(s, act, on) {
    if (on && !s.held.has(act)) this.press(s, act);
    else if (!on && s.held.has(act)) this.lift(s, act);
  }

  press(s, act, simple = false) {
    s.held.add(act);
    const { xr } = this;
    if (act === 'pause') { if (xr.g.mode === 'paused') xr.ui.close('paused'); else xr.pause(); return; }
    const button = act === 'main' ? s.over?.button : null;
    if (button) { s.button = button; xr.panel.press(button, true); this.pulse(s, 0.4, 20); return; }
    if (act === 'main' && xr.placing) { xr.put(); return; }
    if (simple) s.pulls = { time: 0 }; else xr.input.act(act, true);
  }

  lift(s, act) {
    s.held.delete(act);
    const { xr } = this;
    if (act === 'pause') return;
    if (s.button && act === 'main') { xr.panel.press(s.button, false); s.button = null; return; }
    if (s.pulls) { if (!s.pulls.steers) { this.short = 0.12; xr.input.act('main', true); } s.pulls = null; return; }
    xr.input.act(act, false);
  }

  drop(s) {
    [...s.held].forEach((act) => this.lift(s, act));
    if (s.touched) this.xr.panel.press(s.touched, false);
    Object.assign(s, { acts: {}, from: null, touched: null });
  }

  /** The stick of the page and that of the hands together. */
  stick(page) {
    if (this.short > 0) { this.short -= this.xr.dt; if (this.short <= 0) this.xr.input.act('main', false); }
    const { phone, g, led, inside, turn, head } = this.xr;
    const still = { ...page, x: 0, y: 0, turn: 0, tilt: 0, manual: false };
    if (phone.both) return still;
    const [x, y] = [page.x + this.move.x, page.y + this.move.y];
    const l = Math.max(1, Math.hypot(x, y));
    const go = { ...still, x: x / l, y: y / l };
    if (g.player?.s !== null || !led) return go;
    // a visitor without a body goes where the game leads its camera: in VR that turns with the head, and round a model the stick is turned instead
    const off = around(led.way, heading(head.quaternion) + turn);
    if (inside) return { ...go, turn: off, tilt: pitch(head.quaternion) - led.down };
    return { ...go, x: go.x * Math.cos(off) - go.y * Math.sin(off), y: go.y * Math.cos(off) + go.x * Math.sin(off), tilt: 0.1 - led.down };
  }

  // ---- the floor ----
  /** What points at the floor: the hand that was used last, or else the head. */
  from() {
    const s = [...this.sources.values()].filter((o) => o.ray && !o.over && o.source.targetRayMode !== 'gaze');
    return s.find((o) => o.source.handedness === 'right') ?? s[0] ?? null;
  }

  /** Where the floor or a table is hit. Without real hits only the floor is known. */
  floor(frame, s) {
    const { session, space, head, floor, paged } = this.xr;
    if (session.enabledFeatures?.includes('hit-test') ?? session.requestHitTestSource) {
      const key = s?.source ?? 'head';
      if (!this.hits.has(key)) {
        this.hits.set(key, null);
        Promise.resolve(s ? s.source.targetRaySpace : session.requestReferenceSpace('viewer')).then((from) => session.requestHitTestSource({ space: from })).then((hit) => { if (this.hits.has(key)) this.hits.set(key, hit); else hit.cancel(); }).catch(() => {});
      }
      const hit = this.hits.get(key);
      const pose = hit && frame.getHitTestResults(hit)[0]?.getPose(space);
      if (pose && turned.set(0, 1, 0).applyQuaternion(q.copy(pose.transform.orientation)).y > 0.7) return new THREE.Vector3().copy(pose.transform.position);
      if (paged) return null; // a phone knows nothing of the floor until it has found it
    }
    origin.copy(s ? s.ray.from : head.position);
    if (s) way.copy(s.ray.way); else way.set(0, 0, -1).applyQuaternion(head.quaternion);
    flat.constant = -floor;
    const at = new THREE.Ray(origin, way).intersectPlane(flat, new THREE.Vector3());
    return at && at.distanceTo(origin) < 6 ? at : null;
  }

  /** The model stands: nothing has to be found any more. */
  done() { this.hits.forEach((hit) => hit?.cancel()); this.hits.clear(); }

  end() {
    this.sources.forEach((s) => this.drop(s));
    this.sources.clear();
    this.hits.clear();
    this.session = null;
    this.short = 0;
    this.beads.count = 0;
  }

  // ---- what the wearer sees and feels ----
  show() {
    const { panel, placing } = this.xr;
    const shown = [...this.sources.values()].filter((s) => s.ray && (s.over || placing || panel.open));
    this.rays.forEach(({ ray, dot }, i) => {
      const s = shown[i];
      dot.visible = Boolean(s?.over);
      ray.visible = Boolean(s) && s.source.targetRayMode !== 'gaze';
      if (s?.over) dot.position.copy(s.over.at);
      if (!ray.visible) return;
      ray.position.copy(s.ray.from);
      ray.quaternion.setFromUnitVectors(way.set(0, 0, -1), s.ray.way);
      ray.scale.set(1, 1, s.over ? s.over.at.distanceTo(s.ray.from) : 0.6);
    });
  }

  pulse({ source }, strong, ms) { const { gamepad } = source; (gamepad?.hapticActuators?.[0] ?? gamepad?.vibrationActuator)?.pulse?.(strong, ms); }

  buzz(ms) { this.sources.forEach((s) => this.pulse(s, clamp(ms / 100, 0.25, 0.9), ms)); }
}
