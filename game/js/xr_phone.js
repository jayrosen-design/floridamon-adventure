// A phone or tablet as a window into the room. Where the browser can follow the device through the room, it does the hard part, and only fingers have to be understood here. Elsewhere, as on iPhone and iPad, the camera picture lies behind the game and the device feels only how it is turned.
import * as THREE from 'three';
import { $, make } from './dom.js';
import { around, clamp } from './util.js';

const HIGH = 1.35; // how high somebody holds the device over the floor, in metres
const LONG = Math.tan((65 * Math.PI) / 360); // what the back camera of a phone sees along its longer side: about 65 degrees
const LATE = 6; // seconds without a floor until it is guessed
const euler = new THREE.Euler();
const [flat, spin] = [new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), new THREE.Quaternion()];

export default class Phone {
  /** Without WebXR a touch screen with a camera will do. */
  static can() { return window.matchMedia('(pointer: coarse)').matches && Boolean(navigator.mediaDevices?.getUserMedia); }

  constructor(xr) {
    this.xr = xr;
    this.fingers = new Map();
    this.turned = null;
    const { canvas } = xr.view;
    const put = (e) => { if (this.fingers.has(e.pointerId)) this.fingers.set(e.pointerId, [e.clientX, e.clientY]); };
    canvas.addEventListener('pointerdown', (e) => { if (xr.on) { this.fingers.set(e.pointerId, [e.clientX, e.clientY]); this.grip = null; if (xr.placing && xr.spotted) xr.put(); } });
    canvas.addEventListener('pointermove', (e) => { if (xr.on) { put(e); this.pinch(); } });
    ['pointerup', 'pointercancel'].forEach((n) => window.addEventListener(n, (e) => { if (this.fingers.delete(e.pointerId)) { this.grip = null; if (this.fingers.size) xr.input.release(); } })); // the finger that stays starts afresh
    document.body.addEventListener('beforexrselect', (e) => e.preventDefault()); // fingers are read from the page
    window.addEventListener('deviceorientation', (e) => { if (e.beta !== null) this.turned = e; });
    $('cameraGo').addEventListener('click', () => this.open());
    $('cameraNo').addEventListener('click', () => $('camera').close());
    $('roomPut').addEventListener('click', () => { if (!xr.spotted) xr.before(); xr.put(); });
    $('roomLeave').addEventListener('click', () => xr.stop());
  }

  /** Two fingers on the picture. */
  get both() { return this.fingers.size > 1; }

  sorry(button) {
    const was = button.textContent;
    button.textContent = 'Did not start. Try again'; // eslint-disable-line no-param-reassign
    setTimeout(() => { button.textContent = was; }, 4000); // eslint-disable-line no-param-reassign
  }

  // ---- the camera, where there is no WebXR ----
  ask() { $('cameraSaid').textContent = ''; $('camera').showModal(); }

  /** Asks for the camera and the sensors, right in the tap: later the browser would refuse. */
  async open() {
    const feel = window.DeviceOrientationEvent?.requestPermission?.().catch(() => {}); // iPhone and iPad ask for it, others just send it
    try {
      const picture = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
      await feel;
      this.film = make('video', { className: 'film', muted: true, playsInline: true, srcObject: picture });
      this.film.ariaHidden = 'true';
      this.xr.view.canvas.before(this.film);
      await this.film.play();
    } catch (e) {
      console.error(e);
      this.close();
      $('cameraSaid').textContent = 'The camera did not open. Allow it in the settings of your browser, then try again.';
      return;
    }
    $('camera').close();
    this.north = null;
    this.high = HIGH;
    this.xr.floor = 0;
    this.xr.begin('camera', true);
    const loop = (now) => { if (!this.film) return; requestAnimationFrame(loop); this.xr.tick(now); };
    requestAnimationFrame(loop);
  }

  close() { this.film?.srcObject?.getTracks().forEach((t) => t.stop()); this.film?.remove(); this.film = null; }

  /** The head is the device: it knows how it is turned, but not where it is. */
  pose(head) {
    const { camera, canvas } = this.xr.view;
    head.position.set(0, this.high, 0);
    if (this.turned) {
      const { alpha, beta, gamma } = this.turned;
      const r = Math.PI / 180;
      head.quaternion.setFromEuler(euler.set(beta * r, (alpha ?? 0) * r, -gamma * r, 'YXZ')).multiply(flat).multiply(spin.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -(window.screen.orientation?.angle ?? 0) * r));
    } else head.quaternion.setFromEuler(euler.set(-0.75, 0, 0)); // no sensor: a look down at the floor ahead
    // the picture of the camera fills the screen and is cut at two sides, so the angle of view depends on both shapes
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const { videoWidth: a = 4, videoHeight: b = 3 } = this.film ?? {};
    const long = LONG * Math.min(1, (Math.max(w, h) / Math.min(w, h)) / (Math.max(a, b) / Math.min(a, b) || 1));
    camera.fov = (Math.atan(h > w ? long : (long * h) / w) * 360) / Math.PI;
  }

  /** The picture is drawn with clear glass round it and then laid over that of the camera. */
  target() {
    const { view } = this.xr;
    this.glass ??= new THREE.WebGLRenderTarget(4, 4, { samples: view.quality.samples });
    view.resize();
    this.glass.setSize(view.pw, view.ph);
    return this.glass;
  }

  copy() {
    const { renderer } = this.xr.view;
    if (!this.sheet) {
      this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { tMap: { value: this.glass.texture } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D tMap; varying vec2 vUv; void main() { gl_FragColor = texture2D(tMap, vUv); }' }));
      this.sheet.frustumCulled = false;
    }
    renderer.setRenderTarget(null);
    renderer.render(this.sheet, this.xr.view.camera);
  }

  // ---- fingers ----
  /** Two fingers make the model bigger, turn it, and with the camera alone raise or lower the eye. */
  pinch() {
    if (!this.both) return;
    const { xr } = this;
    const [a, b] = [...this.fingers.values()];
    const now = { far: Math.hypot(b[0] - a[0], b[1] - a[1]), turn: Math.atan2(b[1] - a[1], b[0] - a[0]), y: (a[1] + b[1]) / 2 };
    if (this.grip) {
      xr.size = clamp((xr.size * now.far) / Math.max(20, this.grip.far), 0.4, 4);
      xr.turn += around(this.grip.turn, now.turn);
      if (this.high) this.high = clamp(this.high + (now.y - this.grip.y) * 0.004, 0.4, 2.2);
    }
    this.grip = now;
  }

  // ---- the page over the picture ----
  begin() { this.fingers.clear(); this.wait = 0; }

  end() {
    this.close();
    this.high = 0;
    this.fingers.clear();
    $('room').hidden = true;
  }

  /** Tells what to do until the model stands. */
  show() {
    const { xr } = this;
    // without WebXR nobody can look for the floor: the model stands ahead as soon as the device knows how it is held
    if (xr.placing && !xr.session) { this.wait += xr.dt; if (this.turned || this.wait > 0.5) xr.put(); return; }
    const { placing } = xr;
    if ($('room').hidden === placing) $('room').hidden = !placing;
    if (!placing) return;
    this.wait += xr.dt;
    const found = Boolean(xr.spotted);
    const text = found ? 'Tap to put the model there. Pick a spot with room to walk round it.' : 'Move your device slowly over the floor or a table.';
    if ($('roomText').textContent !== text) $('roomText').textContent = text;
    const off = !found && this.wait < LATE;
    if ($('roomPut').disabled !== off) $('roomPut').disabled = off;
  }
}
