// The game in your own room and in a headset. Here a session starts and ends, and here the world gets its place in the room.
// In a room the land is a round model on the floor or on a table. In VR you stand in the world, behind the animal. What the eyes see is worked out in metres of the world, so that nothing else in the game has to know.
import * as THREE from 'three';
import Follow from './camera.js';
import { $ } from './dom.js';
import { U } from './light.js';
import { around, clamp, damp, smooth } from './util.js';
import { seaHeight } from './water.js';
import Hands from './xr_hands.js';
import Rim, { dress, heading, Lens, pitch, X } from './xr_look.js';
import Panel from './xr_panel.js';
import Phone from './xr_phone.js';

const UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);
const STEP = Math.PI / 6; // one turn of the view by the right stick
const HEADSET = /OculusBrowser|Quest|Pico|Wolvic|VR\b/;

/** Headsets that are their own computer get the lightest picture: they draw it twice, 72 times a second. */
export const alone = HEADSET.test(navigator.userAgent);

/** Three.js asks the canvas whether the picture for a headset needs depth and smooth edges. This canvas has neither, because the page draws into a target of its own first. The headset needs both. Call before the renderer is made. */
export function prepare(canvas) {
  canvas.getContext = (...how) => { // eslint-disable-line no-param-reassign
    delete canvas.getContext; // eslint-disable-line no-param-reassign
    const gl = canvas.getContext(...how);
    const own = gl?.getContextAttributes?.bind(gl);
    if (own) gl.getContextAttributes = () => ({ ...own(), depth: true, antialias: true });
    return gl;
  };
}

export default class Xr {
  /** game: what main.js shares. step(dt) moves and draws the game, rests(ms) tells whether it stands still, pause() stops it. */
  constructor(game) {
    Object.assign(this, game);
    this.on = false;
    this.edges = true; // dark edges while moving
    this.head = new THREE.Object3D();
    this.spot = new THREE.Vector3(); // where in the room the model or the visitor stands
    this.mid = new THREE.Vector3(); // which place in the world that is
    this.eye = new THREE.Vector3(); // from where things are chosen to be drawn finely or roughly
    this.q = new THREE.Quaternion();
    this.group = new THREE.Group(); // what stands in the room, in metres of the room
    this.group.matrixAutoUpdate = false;
    this.rim = new Rim();
    this.lens = new Lens();
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffce3a, side: THREE.DoubleSide, depthTest: false, transparent: true }));
    this.group.add(this.mark);
    this.all = [this.group, this.rim.group, this.lens.mesh];
    X.uGotUsed = this.view.post.finish.u.tint;
    this.behind = new Follow(new THREE.PerspectiveCamera(56, 1.2)); // where the visitor of VR stands
    this.view1 = new THREE.PerspectiveCamera(); // three.js writes the pose of the head into it
    this.kept = new THREE.PerspectiveCamera(); // the camera as the head holds it
    this.hands = new Hands(this);
    this.panel = new Panel(this);
    this.phone = new Phone(this);
    this.offer();
  }

  // ---- buttons on the page ----
  async offer() {
    const can = async (mode) => { try { return await navigator.xr.isSessionSupported(mode); } catch { return false; } };
    const [room, vr] = await Promise.all(['immersive-ar', 'immersive-vr'].map(can));
    this.can = { room, vr };
    this.shown = { room: room || Phone.can(), vr };
    document.querySelectorAll('[data-xr]').forEach((b) => b.addEventListener('click', () => this.start(b.dataset.xr, b)));
    $('xrMove').addEventListener('click', () => { this.placed = false; this.ui.close('paused'); });
    $('xrEdges').addEventListener('click', () => { this.edges = !this.edges; this.tell(); });
    $('xrLeave').addEventListener('click', () => this.stop());
    this.tell();
    // the page was opened again for XR, see start()
    const again = document.querySelector(`#title [data-xr="${new URLSearchParams(window.location.search).get('xr') === 'vr' ? 'vr' : 'room'}"]`);
    if (new URLSearchParams(window.location.search).has('xr') && !again.hidden) { again.textContent = `Ready. ${again.textContent}`; again.classList.add('ready'); again.focus(); }
  }

  /** Shows the buttons that make sense now. */
  tell() {
    document.querySelectorAll('[data-xr]').forEach((b) => { b.hidden = this.on || !this.shown[b.dataset.xr]; }); // eslint-disable-line no-param-reassign
    $('xrMove').hidden = !this.on || this.inside;
    $('xrEdges').hidden = !this.inside;
    $('xrEdges').textContent = `Dark edges when moving: ${this.edges ? 'on' : 'off'}`;
    $('xrLeave').hidden = !this.on;
    $('xrLeave').textContent = this.inside ? 'Leave VR' : 'Leave your room';
  }

  // ---- start and end ----
  async start(kind, button) {
    // ==== XR needs the WebGL renderer. With any other the page opens again with it, and asks for one more tap, because a session only starts in one ====
    if (!this.view.renderer.isWebGLRenderer) {
      const ask = new URLSearchParams(window.location.search);
      ask.set('gpu', 'webgl');
      ask.set('xr', kind);
      window.location.search = ask;
      return;
    }
    // ====
    if (kind === 'room' && !this.can.room) { this.phone.ask(); return; }
    let session;
    try {
      session = await navigator.xr.requestSession(kind === 'vr' ? 'immersive-vr' : 'immersive-ar', { optionalFeatures: ['local-floor', 'hand-tracking', 'layers', 'hit-test', 'dom-overlay'], domOverlay: { root: document.body } });
      await this.join(kind, session);
    } catch (e) {
      console.error(e);
      session?.end().catch(() => {});
      this.phone.sorry(button);
    }
  }

  async join(kind, session) {
    const { renderer } = this.view;
    const { xr } = renderer;
    // without a floor of its own the space starts at the head, and the floor is guessed
    this.floor = 0;
    let type = 'local-floor';
    try { await session.requestReferenceSpace(type); } catch { type = 'local'; this.floor = -1.4; }
    xr.setReferenceSpaceType(type);
    xr.setFramebufferScaleFactor(this.view.quality.name === 'high' ? 1 : 0.85);
    xr.setFoveation(kind === 'vr' ? 1 : 0.5);
    xr.cameraAutoUpdate = false;
    await xr.setSession(session);
    if (session.supportedFrameRates?.includes(72)) session.updateTargetFrameRate(72).catch(() => {}); // the game has more to work out than most
    this.space = xr.getReferenceSpace();
    this.space.addEventListener('reset', () => { this.home = null; }); // the wearer has set a new middle
    session.addEventListener('visibilitychange', () => { if (session.visibilityState !== 'visible') this.pause(); });
    xr.addEventListener('sessionend', () => this.end(), { once: true });
    this.session = session;
    this.begin(kind, Boolean(session.domOverlayState));
    xr.setAnimationLoop((now, frame) => this.tick(now, frame));
  }

  /** kind: 'room', 'vr' or 'camera'. paged: the page lies over the picture and can be touched. */
  begin(kind, paged) {
    const { view, follow, input, ui, g } = this;
    Object.assign(this, { on: true, kind, paged, inside: kind === 'vr', size: 1, wide: 0, turn: 0, home: null, body: null, led: null, placed: false, spotted: null, last: performance.now(), narrow: 0, dip: 0, lost: 0 });
    this.base = paged ? 0.45 : 0.75; // half the width of the model, in metres
    this.glass = ['near', 'far', 'fov'].map((k) => [k, view.camera[k]]);
    view.xr = this;
    view.scene.add(...this.all);
    this.rim.group.visible = !this.inside;
    this.lens.mesh.visible = false;
    this.mark.visible = false;
    view.renderer.setClearColor(this.inside ? 0x0b2428 : 0x000000, this.inside ? 1 : 0);
    // the eye is where the head is, and the stick is heard in the direction in which the head looks. These stand before the methods of the classes until the end
    follow.reset = () => { this.home = null; };
    follow.update = (dt, p) => {
      if (this.body !== p) Object.assign(this, { body: p, led: null, home: null });
      this.stand(p);
      return view.under;
    };
    input.read = (dt) => this.hands.stick(Object.getPrototypeOf(input).read.call(input, dt));
    document.body.classList.toggle('room', paged);
    document.body.classList.toggle('filmed', kind === 'camera');
    if (paged) this.phone.begin(); else this.panel.begin();
    this.tell();
    if (g.mode === 'title') $('play').click(); else if (g.mode === 'select' && g.life) $('go').click(); else ui.close('paused');
  }

  stop() { if (this.session) this.session.end().catch(() => {}); else if (this.on) this.end(); }

  /** Everything as it was, with the game on pause. */
  end() {
    const { view, follow, input } = this;
    if (!this.on) return;
    if (view.flora) view.flora.round = null;
    if (this.session) view.renderer.xr.setAnimationLoop(null);
    this.hands.end();
    if (this.paged) this.phone.end(); else this.panel.end();
    Object.assign(this, { on: false, session: null, reach: 0, warm: null, seen: null });
    view.xr = null;
    view.scene.remove(...this.all);
    view.renderer.setClearColor(0x000000, 1);
    [follow, input].forEach((o) => ['reset', 'update', 'read'].forEach((k) => { if (Object.hasOwn(o, k)) delete o[k]; })); // eslint-disable-line no-param-reassign
    follow.new = true;
    follow.shake = 0;
    Object.assign(view.camera, Object.fromEntries(this.glass));
    view.camera.updateProjectionMatrix();
    document.body.classList.remove('room', 'filmed');
    this.tell();
    this.pause();
  }

  // ---- one frame ----
  tick(now, frame) {
    const real = now - this.last;
    this.last = now;
    this.dt = clamp(real / 1000, 0.001, 0.05);
    this.fresh = false;
    this.target = this.session ? this.view.renderer.getRenderTarget() : this.phone.target();
    if (this.session) {
      const pose = frame.getViewerPose(this.space);
      if (!pose) return; // the headset has lost its bearings for a moment
      this.head.position.copy(pose.transform.position);
      this.head.quaternion.copy(pose.transform.orientation);
      this.view.renderer.xr.updateCamera(this.view1);
    } else this.phone.pose(this.head);
    this.hands.read(frame);
    if (this.placing && this.session) this.aim(frame);
    if (this.paged) this.phone.show(); else this.panel.show();
    if (this.placing || this.warm || this.rests(real) || !this.view.land) this.still(); else this.step(this.dt);
  }

  /** The world stands still, but the head does not. */
  still() {
    const { view } = this;
    view.look(view.focus);
    if (view.land && this.g.life && !this.placing && !this.warm) view.draw(0); else this.render(0);
  }

  /** Somebody is on the way: an animal, or a visitor without a body. */
  get live() { return this.g.mode === 'play' || this.g.mode === 'roam'; }

  /** From the page: what the finish would have done to the picture. */
  get finish() { return this.view.post.finish.u; }

  // ---- where the world stands ----
  /** The model still needs its place in the room. */
  get placing() { return this.on && !this.inside && !this.placed && this.live; }

  /** Looks for the floor or a table where the wearer points, or in the middle of the screen. */
  aim(frame) {
    const from = this.hands.from();
    this.spotted = this.hands.floor(frame, from) ?? null;
    this.mark.visible = Boolean(this.spotted);
    if (this.spotted) { this.mark.position.copy(this.spotted); this.mark.scale.setScalar(this.base * this.size); }
  }

  /** Puts the model down where the ring is, or else on the floor ahead. */
  put() {
    if (this.spotted) this.spot.copy(this.spotted); else this.before();
    this.turn = (this.g.player?.yaw ?? 0) - heading(this.head.quaternion); // the animal looks away from us, as it does on the page
    Object.assign(this, { placed: true, spotted: null });
    this.mark.visible = false;
    this.hands.done();
    this.ui.hint(this.help, { long: 7000 });
  }

  /** The floor ahead: in front of the feet, and with a phone where the middle of the screen looks. */
  before() {
    const { head: { position, quaternion }, paged, floor } = this;
    const a = heading(quaternion);
    const near = this.base * this.size + 0.6;
    const { y } = new THREE.Vector3(0, 0, -1).applyQuaternion(quaternion);
    const far = paged ? clamp((position.y - floor) * Math.sqrt(1 - y * y) / Math.max(-y, 0.01), near, near + 1) : near;
    this.spot.set(position.x + Math.sin(a) * far, floor, position.z + Math.cos(a) * far);
  }

  /** What to do, in place of the words for the page. */
  get help() {
    if (!this.on) return null;
    if (this.paged) return 'Drag anywhere to move. Use two fingers to make the model bigger or to turn it.';
    return this.hands.bare ? 'Pinch with your left hand and drag to move. Pinch with your right hand to act.' : 'The left stick moves. The trigger is the big button. The right stick turns.';
  }

  /** One step round, by the right stick. */
  round(way) {
    this.turn += way * STEP;
    if (this.inside) this.behind.view += way * STEP;
  }

  /** Works out where the eyes are in the world. Once in every frame. */
  stand(p) {
    this.fresh = true;
    const { view, g: { life }, head, group } = this;
    if (p && life && view.land) if (this.inside) this.follows(p, life); else this.model(p);
    const k = this.scale ?? 1;
    this.q.setFromAxisAngle(UP, this.turn);
    group.matrix.compose(new THREE.Vector3(), this.q, ONE.clone().multiplyScalar(k));
    group.matrix.setPosition(this.spot.clone().applyMatrix4(group.matrix).negate().add(this.mid));
    const { camera } = view;
    camera.position.copy(head.position).applyMatrix4(group.matrix);
    camera.quaternion.copy(this.q).multiply(head.quaternion);
    camera.near = 0.05 * (this.inside ? 1 : k);
    camera.far = this.inside ? 2600 : 60 * k;
    if (this.session) this.eyes(k); else camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    this.kept.copy(camera, false);
    this.eye.copy(camera.position);
    if (!this.inside) { this.eye.sub(this.mid).clampLength(0, this.wide * 1.1).add(this.mid); view.under = false; }
  }

  /** Moves each eye of the headset into the world. Depth is stretched along with it, so the glass shows the same picture as if the world had been shrunk instead. */
  eyes(k) {
    const { camera } = this.view;
    const both = this.view.renderer.xr.getCamera();
    let [w, h] = [0, 0];
    both.cameras.forEach((c) => {
      const e = c.projectionMatrix.elements;
      [w, h] = [Math.max(w, (Math.abs(e[8]) + 1) / e[0]), Math.max(h, (Math.abs(e[9]) + 1) / e[5])];
      e[14] *= k;
      c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      c.matrixWorld.compose(new THREE.Vector3().setFromMatrixPosition(c.matrix).applyMatrix4(this.group.matrix), this.q.clone().multiply(c.quaternion), ONE);
      c.matrixWorldInverse.copy(c.matrixWorld).invert();
    });
    this.lines = both.cameras[0].viewport.w;
    // the camera of the game sees what both eyes see, and a little more, because the head is fast
    const more = both.cameras.length > 1 ? 1.15 : 1;
    camera.fov = (Math.atan(h * more) * 360) / Math.PI;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (both.cameras.length === 1) { camera.projectionMatrix.copy(both.cameras[0].projectionMatrix); camera.projectionMatrixInverse.copy(both.cameras[0].projectionMatrixInverse); }
    camera.updateMatrixWorld();
    both.matrixWorld.copy(camera.matrixWorld);
    both.matrixWorldInverse.copy(camera.matrixWorld).invert();
    both.projectionMatrix.copy(camera.projectionMatrix);
  }

  /** A round piece of land with the animal in its middle. It is wider while the animal is high in the air, and narrower on a small screen. */
  model(body) {
    const { view: { land }, dt } = this;
    const { hero } = body;
    const p = body.s === null && this.led ? { ...body, x: this.led.at.x, y: this.led.at.y, z: this.led.at.z } : body; // round a visitor: what the stick moves is the eye
    const wide = Math.max(1.2, (p.air ? hero.far ?? hero.back : hero.back) * (this.paged ? 2 : 2.6), (p.y - Math.max(land.height(p.x, p.z), 0)) * 0.9);
    let low = 0.3;
    for (let r = 0; r <= 1; r += 0.25) for (let a = 0; a < 6.28; a += 0.4) low = Math.min(low, land.height(p.x + Math.sin(a) * r * wide, p.z + Math.cos(a) * r * wide));
    const foot = Math.min(low, land.height(p.x, p.z)) - wide * 0.09;
    if (!this.home) {
      this.home = body;
      Object.assign(this, { wide, foot });
      if (!this.placed) { this.before(); this.turn = (this.live ? p.yaw : p.yaw + 2.5) - heading(this.head.quaternion); }
    }
    this.wide = damp(this.wide, wide, 1.2, dt);
    this.foot = damp(this.foot, foot, 1.5, dt);
    this.mid.set(p.x, this.foot, p.z);
    this.scale = this.wide / (this.base * this.size);
    this.reach = this.wide * 1.1;
    X.uDisc.value.set(p.x, p.z, this.wide, this.foot);
    this.follow.view = heading(this.head.quaternion) + this.turn;
    U.uGap.value.set(p.x, p.y + (hero.look ?? 0) * 0.6, p.z, hero.back * 0.26);
  }

  /** In VR. The head may lean and duck, but not into the ground, and not half into the water. */
  follows(p, life) {
    const { dt, head, scale } = this;
    const { land } = this.view;
    const was = this.mid.clone();
    const below = p.s === null ? this.visits() : this.trails(p, life);
    this.spot.copy(this.home);
    const eye = head.position.clone().sub(this.home).multiplyScalar(this.scale).applyAxisAngle(UP, this.turn).add(this.mid);
    const ground = land.height(eye.x, eye.z);
    const sea = seaHeight(eye.x, eye.z, -ground);
    const high = Math.max(below ? Math.min(eye.y, sea - 0.12) : Math.max(eye.y, sea + 0.12), ground + 0.12);
    this.mid.y += high - eye.y;
    this.view.under = below && high < sea;
    const speed = this.dip < 1 && scale === this.scale ? was.sub(this.mid).length() / dt / scale : 0;
    this.narrow = damp(this.narrow, this.edges ? smooth(0.4, 4, speed) * 0.9 : 0, 4, dt);
    this.dip = Math.max(0, this.dip - dt * 2.5);
    this.reach = 0;
  }

  /** A visitor without a body stands where the game has put the camera. */
  visits() {
    const { led, head } = this;
    this.scale = 1;
    if (!this.home) { this.home = head.position.clone(); this.turn = led.way - heading(head.quaternion); }
    this.mid.copy(led.at);
    return led.under;
  }

  /** Behind the animal, as on the page, but the world never tilts and never turns by itself. */
  trails(p, life) {
    const { behind, dt, head } = this;
    const looks = heading(head.quaternion);
    this.scale = clamp(p.hero.back / 2.4, 0.16, 1); // the smaller the animal, the smaller are we
    if (!this.home) {
      this.home = head.position.clone();
      this.dip = 1; // a new place comes with a blink
      behind.reset(p);
      Object.assign(behind, { sunk: p.under ? 1 : 0, air: p.air || p.perch ? 1 : 0, stay: 0 }); // no slow way there: the eye begins where it belongs
      if (!this.live) behind.view = p.yaw + 2.6; // whoever chooses sees its face
      this.turn = behind.view - looks;
    }
    const view = looks + this.turn;
    // left behind the back, the animal is brought before the eyes again, with a blink and not with a swing
    this.lost = Math.abs(around(view, behind.view)) > 0.9 && p.v > 0.05 ? this.lost + dt : 0;
    if (this.lost > 0.8) { this.lost = 0; this.dip = 1; behind.view = view; behind.new = true; }
    this.follow.view = view;
    const { below } = behind;
    behind.update(dt, p, { turn: 0, tilt: 0, manual: true }, life);
    if (below !== behind.below) { this.dip = 1; behind.new = true; behind.update(dt, p, { turn: 0, tilt: 0, manual: true }, life); } // through the skin of the water with a blink as well
    this.mid.copy(behind.camera.position);
    return behind.below;
  }

  /** In place of View.look: what is in sight. */
  look(focus) {
    const { view } = this;
    const { camera, frustum, herd } = view;
    view.focus.copy(focus);
    if (!this.session) view.resize();
    if (this.fresh) camera.copy(this.kept, false); // an animal that leads the camera itself, as an osprey in its dive, cannot do so here
    else {
      // the game has set the camera itself: in its menus, and for a visitor without a body
      if (!(this.body || this.led) || !camera.position.equals(this.kept.position)) Object.assign(this, { body: null, led: { at: camera.position.clone(), way: heading(camera.quaternion), down: pitch(camera.quaternion), under: view.under } });
      this.stand(this.body ?? this.g.player);
    }
    herd.speck = (4 / (this.session ? this.lines : view.ph)) * 2 * Math.tan((camera.fov * Math.PI) / 360);
    if (this.inside) { frustum.setFromProjectionMatrix(view.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); return; }
    // of the model everything is in sight, and nothing else
    const { x, z } = this.mid;
    const r = this.wide * 1.04;
    if (view.flora) view.flora.round = X.uDisc.value;
    [[1, 0, 0, r - x], [-1, 0, 0, r + x], [0, 0, 1, r - z], [0, 0, -1, r + z], [0, 1, 0, 1e4], [0, -1, 0, 1e4]].forEach((n, i) => frustum.planes[i].setComponents(...n));
  }

  /** In place of the last steps of View.draw: each eye straight to its glass. */
  render(dt) {
    const { view, inside } = this;
    const { renderer, scene, sky, flora, post } = view;
    renderer.setRenderTarget(this.target);
    const ready = Boolean(view.land && this.g.life) && !this.placing;
    if (ready && this.seen !== view.land) { // the shaders of a new place are made without holding up the picture
      this.seen = view.land;
      this.rim.settle(view.ground);
      const undress = dress(scene, !inside, true);
      const made = renderer.compileAsync(scene, view.camera).then(() => { if (this.warm === made) this.warm = null; });
      this.warm = made;
      undress();
    }
    // a model has no sky, no trees behind its edge, and none of what floats round an eye that stands in the world
    const hide = ready && !this.warm ? [this.effects.air, !inside && sky.mesh, !inside && this.effects.rain, !inside && this.effects.motes, !inside && flora.flats].filter(Boolean) : scene.children.filter((o) => o !== this.group);
    const shown = hide.map((o) => o.visible);
    hide.forEach((o) => { o.visible = false; });
    const { uFog, uMist, uAbsorb } = U;
    const thick = [uFog.value, uMist.value, uAbsorb.value.clone()];
    if (!inside) { uFog.value = 0; uMist.value = 0; uAbsorb.value.multiplyScalar(0.4); X.uAlarm.value = Math.max(this.finish.fear.value, Math.min(1, this.finish.hurt.value)); }
    if (view.place) post.adapt(view.camera, dt);
    if (inside) this.lens.set(this.narrow, { ...this.finish, blink: { value: Math.max(this.g.mode === 'play' ? this.finish.blink.value : 0, this.dip) } });
    const undress = dress(scene, !inside);
    renderer.xr.enabled = Boolean(this.session);
    renderer.render(scene, view.camera);
    renderer.xr.enabled = false;
    undress();
    [uFog.value, uMist.value] = thick;
    uAbsorb.value.copy(thick[2]);
    hide.forEach((o, i) => { o.visible = shown[i]; });
    if (!this.session) this.phone.copy();
  }

  // ---- what the rest of the game asks for ----
  /** A pin for something in the world. In a room it stays on the edge of the model. */
  pin(at) {
    if (!this.inside) {
      const far = Math.hypot(at.x - this.mid.x, at.z - this.mid.z) / (this.wide * 0.96);
      if (far > 1) at.set(this.mid.x + (at.x - this.mid.x) / far, Math.max(this.view.land.height(at.x, at.z), 0) + this.wide * 0.05, this.mid.z + (at.z - this.mid.z) / far);
    }
    return this.paged ? null : at.clone();
  }

  buzz(ms) { if (this.session) this.hands.buzz([ms].flat()[0]); }
}
