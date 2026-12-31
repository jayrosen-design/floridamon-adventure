// A stand-in for a headset or a phone that knows WebXR, for tests in a browser without either. It runs in the page before the game: window.fake holds the device, and fake.frames(n) lets time pass. What the game draws lands in a real picture that can be read back.
(() => {
  const same = { x: 0, y: 0, z: 0, w: 1 };
  /** A place and a turn, with the matrix that goes with it. */
  const pose = (p = {}, q = same) => {
    const { x, y, z, w } = { ...same, ...q };
    const at = { x: 0, y: 0, z: 0, w: 1, ...p };
    return { transform: { position: at, orientation: { x, y, z, w }, matrix: new Float32Array([1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, at.x, at.y, at.z, 1]) }, emulatedPosition: false };
  };
  /** Turned left by yaw and up by pitch. */
  const turn = (yaw = 0, pitch = 0) => { const [a, b, c, d] = [Math.sin(yaw / 2), Math.cos(yaw / 2), Math.sin(pitch / 2), Math.cos(pitch / 2)]; return { x: b * c, y: a * d, z: -a * c, w: b * d }; };
  const lens = ([l, r, b, t], near, far) => new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, (r + l) / (r - l), (t + b) / (t - b), (near + far) / (near - far), -1, 0, 0, (2 * near * far) / (near - far), 0]);

  class Space extends EventTarget { constructor(at) { super(); this.pose = at; } }

  const fake = {
    modes: ['immersive-ar', 'immersive-vr'],
    overlay: false, // does the page lie over the picture, as on a phone
    size: [480, 480], // of one eye
    eyes: [{ eye: 'left', x: -0.032, open: [-1.1, 0.9, -1.0, 0.95] }, { eye: 'right', x: 0.032, open: [-0.9, 1.1, -1.0, 0.95] }], // tangents of the edges, as uneven as in a real headset
    head: { at: { x: 0, y: 1.6, z: 0 }, yaw: 0, pitch: 0 },
    floor: null, // what the search for a floor finds: a point
    sources: [],
    pulses: [],
    asked: [],
    pose,
    turn,
    Space,
    /** A controller, a hand or a simple pointer. */
    source(handedness, more = {}) {
      const s = { handedness, targetRayMode: 'tracked-pointer', targetRaySpace: new Space(pose({ x: handedness === 'left' ? -0.2 : 0.2, y: 1.2, z: -0.3 })), gripSpace: new Space(pose({ x: handedness === 'left' ? -0.2 : 0.2, y: 1.2, z: -0.3 })), profiles: [], ...more };
      fake.sources.push(s);
      return s;
    },
    pad() { return { mapping: 'xr-standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 6 }, () => ({ pressed: false, value: 0 })), hapticActuators: [{ pulse: (strong, ms) => fake.pulses.push([strong, ms]) }] }; },
    /** The 25 joints of a hand. at: names and places of those that matter. */
    hand(at) {
      const names = ['wrist', ...['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'].flatMap((f) => ['metacarpal', 'phalanx-proximal', ...(f === 'thumb' ? [] : ['phalanx-intermediate']), 'phalanx-distal', 'tip'].map((j) => `${f}-${j}`))];
      return new Map(names.map((n) => [n, Object.assign(new Space(pose(at[n] ?? at.wrist, n === 'wrist' ? at.turn : same)), { radius: 0.008 })]));
    },
    /** Points a source from one place at another. */
    aim(source, from, to) {
      const [x, y, z] = [to.x - from.x, to.y - from.y, to.z - from.z];
      source.targetRaySpace.pose = pose(from, turn(Math.atan2(-x, -z), Math.atan2(y, Math.hypot(x, z)))); // eslint-disable-line no-param-reassign
    },
    /** Lets n frames pass. */
    frames(n = 1, ms = 1000 / 72) {
      const { session } = fake;
      for (let i = 0; i < n && !session.ended; i += 1) {
        fake.now += ms;
        const calls = [...session.calls.values()];
        session.calls.clear();
        const was = fake.gl.getParameter(fake.gl.FRAMEBUFFER_BINDING); // three.js remembers what it has bound
        fake.gl.bindFramebuffer(fake.gl.FRAMEBUFFER, session.layer.framebuffer);
        fake.gl.clearColor(0, 0, 0, 0); // every frame begins with clear glass
        fake.gl.clear(fake.gl.COLOR_BUFFER_BIT | fake.gl.DEPTH_BUFFER_BIT); // eslint-disable-line no-bitwise
        fake.gl.bindFramebuffer(fake.gl.FRAMEBUFFER, was);
        calls.forEach((call) => call(fake.now, session.frame()));
      }
    },
    /** What the eyes see, side by side: { width, height, data }, the first row at the top. */
    look() {
      const { gl, session: { layer } } = fake;
      const { framebufferWidth: w, framebufferHeight: h } = layer;
      const data = new Uint8Array(w * h * 4);
      const was = gl.getParameter(gl.FRAMEBUFFER_BINDING);
      gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.bindFramebuffer(gl.FRAMEBUFFER, was);
      const out = new Uint8ClampedArray(data.length);
      for (let y = 0; y < h; y += 1) out.set(data.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      return { width: w, height: h, data: out };
    },
  };

  class Layer {
    constructor(session, gl, { depth, antialias, alpha }) {
      Object.assign(this, { depth, antialias, alpha, ignoreDepthValues: true, framebufferWidth: fake.size[0] * fake.eyes.length, framebufferHeight: fake.size[1] });
      fake.gl = gl;
      const [w, h] = [this.framebufferWidth, this.framebufferHeight];
      const was = gl.getParameter(gl.TEXTURE_BINDING_2D); // three.js remembers what it has bound
      const picture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, picture);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      gl.bindTexture(gl.TEXTURE_2D, was);
      this.framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
      if (depth) {
        const deep = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, deep);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, deep);
        gl.bindRenderbuffer(gl.RENDERBUFFER, null);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    getViewport(view) { return { x: view.i * fake.size[0], y: 0, width: fake.size[0], height: fake.size[1] }; } // eslint-disable-line class-methods-use-this
  }

  class Session extends EventTarget {
    constructor(mode, { requiredFeatures = [], optionalFeatures = [] } = {}) {
      super();
      Object.assign(this, { mode, calls: new Map(), n: 0, visibilityState: 'visible', environmentBlendMode: mode === 'immersive-ar' ? 'alpha-blend' : 'opaque', renderState: { depthNear: 0.1, depthFar: 1000 }, enabledFeatures: [...requiredFeatures, ...optionalFeatures].filter((f) => f !== 'layers' && (f !== 'dom-overlay' || fake.overlay)) });
      if (fake.overlay) this.domOverlayState = { type: 'screen' };
    }

    get inputSources() { return fake.sources; } // eslint-disable-line class-methods-use-this

    async requestReferenceSpace(type) { return Object.assign(new Space(pose()), { type }); } // eslint-disable-line class-methods-use-this

    async requestHitTestSource({ space }) { return { space, cancel() {} }; } // eslint-disable-line class-methods-use-this

    updateRenderState(more) { Object.assign(this.renderState, more); this.layer = more.baseLayer ?? this.layer; }

    requestAnimationFrame(call) { this.n += 1; this.calls.set(this.n, call); return this.n; }

    cancelAnimationFrame(n) { this.calls.delete(n); }

    async end() { this.ended = true; this.dispatchEvent(new Event('end')); }

    /** How a simple pointer tells that it is pressed. */
    tell(type, inputSource) { this.dispatchEvent(Object.assign(new Event(type), { inputSource, frame: this.frame() })); }

    frame() {
      const { at, yaw, pitch } = fake.head;
      const q = turn(yaw, pitch);
      const { depthNear, depthFar } = this.renderState;
      return {
        session: this,
        getViewerPose: () => ({ ...pose(at, q), views: fake.eyes.map(({ eye, x, open }, i) => ({ i, eye, projectionMatrix: lens(open, depthNear, depthFar), ...pose({ x: at.x + Math.cos(yaw) * x, y: at.y, z: at.z - Math.sin(yaw) * x }, q) })) }),
        getPose: (space) => space.pose,
        getJointPose: (joint) => ({ ...joint.pose, radius: joint.radius }),
        getHitTestResults: () => (fake.floor ? [{ getPose: () => pose(fake.floor) }] : []),
      };
    }
  }

  delete window.XRWebGLBinding;
  window.XRWebGLLayer = Layer;
  window.WebGL2RenderingContext.prototype.makeXRCompatible = async () => {};
  Object.defineProperty(navigator, 'xr', { configurable: true, value: Object.assign(new EventTarget(), {
    isSessionSupported: async (mode) => fake.modes.includes(mode),
    requestSession: async (mode, options) => { fake.asked.push([mode, options]); fake.now = performance.now(); fake.session = new Session(mode, options); return fake.session; },
  }) });
  window.fake = fake;
})();
