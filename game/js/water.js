// Water: still and dark in the swamp, rolling and clear at the sea. Mirrors the world, carries real ripples, and looks right from below.
import * as THREE from 'three';
import { patch, Tiles } from './ground.js';
import { surface, U } from './light.js';
import { SIZE } from './land.js';
import { random } from './util.js';

const RIPPLES = 256;
const WIDE = 36; // metres covered by the ripples round the player
const SHEET = new THREE.PlaneGeometry(2, 2); // one for all places
const DROPS = 10;

/** Slopes of small tiling waves. */
function chop(size = 256) {
  const rnd = random(9);
  const waves = Array.from({ length: 46 }, () => { const a = rnd() * 6.2832; const f = 2 + Math.floor(rnd() ** 1.6 * 24); return [Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), rnd() * 6.2832, 1 / (f + 2)]; });
  const d = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1, i += 4) {
      let [sx, sy, h] = [0, 0, 0];
      waves.forEach(([a, b, p, k]) => { const t = ((a * x + b * y) / size) * 6.2832 + p; const c = Math.cos(t) * k; sx += c * a; sy += c * b; h += Math.sin(t) * k; });
      d[i] = 128 + sx * 15; d[i + 1] = 128 + sy * 15; d[i + 2] = 128 + h * 60; d[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(d, size, size);
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return t;
}
const CHOP = chop();

/** Rings that really spread: a small height field on the graphics card that follows the player. */
class Ripples {
  constructor() {
    const make = () => new THREE.WebGLRenderTarget(RIPPLES, RIPPLES, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.targets = [make(), make()];
    this.centre = new THREE.Vector2();
    this.drops = [];
    this.uniforms = { tOld: { value: null }, uShift: { value: new THREE.Vector2() }, uDrops: { value: Array.from({ length: DROPS }, () => new THREE.Vector4(0, 0, 1, 0)) } };
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`
        varying vec2 vUv;
        uniform sampler2D tOld;
        uniform vec2 uShift;
        uniform vec4 uDrops[${DROPS}];
        void main() {
          float e = 1.0 / ${RIPPLES}.0;
          vec2 q = vUv + uShift;
          vec2 c = texture2D(tOld, q).rg;
          float n = texture2D(tOld, q + vec2(e, 0.0)).r + texture2D(tOld, q - vec2(e, 0.0)).r + texture2D(tOld, q + vec2(0.0, e)).r + texture2D(tOld, q - vec2(0.0, e)).r;
          float h = (n * 0.5 - c.g) * 0.982;
          for (int i = 0; i < ${DROPS}; i += 1) { vec4 d = uDrops[i]; if (d.w == 0.0) continue; float r = length(vUv - d.xy) / d.z; h += d.w * exp(-r * r * 3.0); }
          vec2 b = min(q, 1.0 - q);
          h *= smoothstep(0.0, 0.06, min(b.x, b.y));
          gl_FragColor = vec4(clamp(h, -0.5, 0.5), c.r * step(0.0, min(b.x, b.y)), 0.0, 1.0);
        }`,
    });
    this.scene = new THREE.Scene();
    const quad = new THREE.Mesh(SHEET, material);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.clock = 0;
    this.fresh = true;
  }

  drop(x, z, r, power) { if (this.drops.length < 40) this.drops.push([x, z, r, power]); }

  step(renderer, dt, x, z) {
    this.clock = Math.min(0.05, this.clock + dt);
    const cell = WIDE / RIPPLES;
    while (this.clock >= 1 / 60) {
      this.clock -= 1 / 60;
      const [cx, cz] = [Math.round(x / cell) * cell, Math.round(z / cell) * cell];
      const { uShift, uDrops, tOld } = this.uniforms;
      uShift.value.set((cx - this.centre.x) / WIDE, (cz - this.centre.y) / WIDE);
      this.centre.set(cx, cz);
      uDrops.value.forEach((d, i) => { const p = this.drops[i]; if (p) d.set((p[0] - cx) / WIDE + 0.5, (p[1] - cz) / WIDE + 0.5, Math.max(p[2], cell * 1.6) / WIDE, p[3]); else d.w = 0; });
      this.drops.splice(0, DROPS);
      tOld.value = this.targets[0].texture;
      renderer.setRenderTarget(this.targets[1]);
      renderer.render(this.scene, this.camera);
      this.targets.reverse();
    }
    renderer.setRenderTarget(null);
  }
}

export default class Water {
  constructor(place, land, quality) {
    this.land = land;
    const { water } = place;
    this.ripples = quality.ripples ? new Ripples() : null;
    this.mirrorSize = quality.mirror;
    this.target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 0, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.camera = new THREE.PerspectiveCamera();
    this.matrix = U.uMirror.value;
    U.uMirrorPic.value = this.target.texture;
    this.uniforms = {
      tChop: { value: CHOP }, tRipple: { value: null }, uRippleAt: { value: new THREE.Vector4(0, 0, WIDE, 0) }, uScum: { value: water.scum }, uSpill: U.uSpill, uPushW: U.uPush,
    };
    const material = surface({
      side: THREE.DoubleSide,
      uniforms: this.uniforms,
      extra: { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor },
      vertex: /* glsl */`
        attribute vec3 tile;
        uniform sampler2D tRipple;
        uniform vec4 uRippleAt;
        varying vec3 vP;
        varying float vDepth;
        void main() {
          // seen from below the squares overlap a little, or the bright sky shines through the seams
          vec2 q = tile.xy + (position.xz + (position.xz - 0.5) * 0.006 * uUnder) * tile.z;
          float land = landAt(q);
          float y = seaAt(q, -land);
          vec2 r = (q - uRippleAt.xy) / uRippleAt.z + 0.5;
          // close to the eye the skin of the water stays smooth, or a ring would cut through the picture
          if (uRippleAt.w > 0.5 && min(r.x, r.y) > 0.0 && max(r.x, r.y) < 1.0) y += textureLod(tRipple, r, 0.0).r * 0.5 * smoothstep(0.4, 2.0, distance(q, cameraPosition.xz));
          vP = vec3(q.x, y, q.y);
          vDepth = y - land;
          gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
        }`,
      fragment: /* glsl */`
        varying vec3 vP;
        varying float vDepth;
        uniform sampler2D uMirrorPic, tChop, tRipple;
        uniform mat4 uMirror;
        uniform vec4 uRippleAt, uSpill;
        uniform vec4 uPushW[8];
        uniform float uScum;
        float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        vec2 rainRings(vec2 p) {
          vec2 g = vec2(0.0);
          for (int k = 0; k < 2; k += 1) {
            vec2 q = p * (1.7 + float(k) * 0.9) + float(k) * 7.3;
            vec2 i = floor(q);
            float h = hash2(i);
            float t = fract(uTime * (0.9 + h * 0.6) + h * 9.0);
            vec2 c = fract(q) - 0.5 - (vec2(hash2(i + 3.1), hash2(i + 5.7)) - 0.5) * 0.5;
            float r = length(c);
            g += c / max(r, 0.01) * sin((r - t * 0.42) * 46.0) * smoothstep(0.09, 0.0, abs(r - t * 0.42)) * (1.0 - t) * step(h, uRain * 1.2);
          }
          return g;
        }
        void main() {
          float land = landAt(vP.xz);
          float depth = vP.y - land;
          // an uneven edge, finer than the one metre steps of the map
          if (uUnder < 0.5) depth -= texture(uNoise, vP.xz * 0.43).g * 0.075 * smoothstep(0.32, 0.0, depth);
          if (depth < 0.0) discard;
          vec3 way = vP - cameraPosition;
          float far = length(way);
          vec3 e = -way / far;
          float sea = uSwell * smoothstep(uOpen - 5.0, uOpen + 40.0, vP.x);
          float wind = (0.018 + uWind.z * 0.075) * (1.0 + sea * 1.7) * smoothstep(0.0, 0.3, depth) + uWet * 0.01;
          vec2 flow = uWind.xy * uTime;
          vec2 s = (texture(tChop, vP.xz * 0.085 + flow * 0.010).rg - 0.5) * 1.3 + (texture(tChop, vP.zx * 0.31 - flow.yx * 0.022).rg - 0.5) + (texture(tChop, vP.xz * 1.15 + flow * 0.05).rg - 0.5) * 0.6 * smoothstep(30.0, 4.0, far);
          s += (texture(tChop, vP.xz * 5.1 + flow * 0.12).rg - 0.5) * 0.9 * smoothstep(5.0, 0.4, far);
          s *= wind * 4.0 * mix(1.0, 0.35, smoothstep(20.0, 160.0, far) * (1.0 - sea));
          vec2 rip = vec2(0.0);
          if (uRippleAt.w > 0.5) {
            vec2 r = (vP.xz - uRippleAt.xy) / uRippleAt.z + 0.5;
            if (min(r.x, r.y) > 0.0 && max(r.x, r.y) < 1.0) { float t = 1.0 / ${RIPPLES}.0; rip = vec2(texture(tRipple, r - vec2(t, 0.0)).r - texture(tRipple, r + vec2(t, 0.0)).r, texture(tRipple, r - vec2(0.0, t)).r - texture(tRipple, r + vec2(0.0, t)).r) * 2.6; }
          }
          s += rip;
          if (uRain > 0.01 && far < 40.0) s += rainRings(vP.xz) * 0.35 * smoothstep(40.0, 8.0, far);
          if (sea > 0.01) { float o = 0.6; s += vec2(seaAt(vP.xz - vec2(o, 0.0), depth) - seaAt(vP.xz + vec2(o, 0.0), depth), seaAt(vP.xz - vec2(0.0, o), depth) - seaAt(vP.xz + vec2(0.0, o), depth)) / (2.0 * o); }
          vec3 n = normalize(vec3(s.x, 1.0, s.y));
          if (uUnder > 0.5) {
            // from below: the whole sky squeezed into a round window, and round it a mirror that shows the floor
            vec3 v = -e;
            s *= 1.6 / (1.0 + far * 0.06);
            s /= 1.0 + length(s); // no wave stands steeper than 45 degrees
            n = normalize(vec3(s.x, 1.0, s.y));
            float up = max(dot(v, n), 0.0);
            // light bends flat at the rim of the window, 49 degrees from straight up. Ripples too fine to see blur the rim, more so far away
            float bent = 1.0 - 1.77 * (1.0 - up * up);
            vec3 t = normalize((v - n * up) * 1.33 + n * sqrt(max(bent, 0.002)));
            float blur = 0.05 + 0.10 * smoothstep(2.0, 25.0, far) + min(fwidth(up), 0.25);
            float f = 1.0 - 0.98 * smoothstep(0.66 - blur, 0.68 + blur * 1.6, up);
            float s0 = max(dot(t, uSun), 0.0);
            vec3 sky = skyBase(t) * 1.5 + uSunCol * cloudShade(vP.xz) * (pow(s0, 700.0) * 9.0 + pow(s0, 60.0) * 0.55 + pow(s0, 9.0) * 0.10);
            vec3 r = reflect(v, -n);
            r.y = min(r.y, -0.04);
            float down = min(depth / -r.y, 90.0);
            vec3 low = uFloor * tintAt(vP.xz + r.xz * down, 0.8) * (uUp + uSunCol * uSun.y) * exp(-depth * uAbsorb);
            // the mirror: the floor below, dimmed by the water on the way there and back
            vec3 k = uSight + uAbsorb * -r.y;
            vec3 glass = low * exp(-down * uSight) + uDeepLit * 0.85 * uSight / k * (1.0 - exp(-k * down));
            float a = mix(0.42, 1.0, f);
            gl_FragColor = vec4(murk(mix(sky, glass, f), v, far) * a, a);
            return;
          }
          float face = max(dot(n, e), 0.0);
          float f = 0.02 + 0.98 * pow(1.0 - max(face, 0.02), 5.0);
          f *= mix(1.0, 0.82, clamp(wind * 5.0, 0.0, 1.0));
          vec4 m = uMirror * vec4(vP.x, 0.0, vP.z, 1.0);
          vec2 uv = m.xy / m.w + n.xz * vec2(0.55, 0.9) * (0.35 + 0.65 * smoothstep(0.0, 12.0, far));
          vec3 r = reflect(-e, n);
          #ifdef XR
          vec3 mirror = skyBase(vec3(r.x, abs(r.y), r.z)); // a mirror picture for each eye would cost too much
          #else
          // ripples too fine to see spread the picture, mostly up and down, and more for what stands far behind the water
          float spread = clamp(wind * 26.0, 0.0, 1.0) * smoothstep(1.0, 40.0, far);
          vec2 up = vec2(0.0, 0.006 + 0.022 * spread);
          vec3 mirror = vec3(0.0);
          for (int i = -1; i <= 1; i += 1) mirror += min(textureLod(uMirrorPic, clamp(uv + up * float(i) * spread, 0.002, 0.998), spread * 2.4).rgb, vec3(12.0)) * (i == 0 ? 0.4 : 0.3);
          #endif
          if (sea > 0.01) mirror = mix(mirror, skyBase(vec3(r.x, abs(r.y), r.z)), 0.65 * sea);
          vec3 c = mirror;
          float a = f;
          vec3 light = uUp + uSunCol * max(uSun.y, 0.0) * 0.6;
          // the sun broken up on the waves
          vec3 h = normalize(e + uSun);
          float nh = max(dot(n, h), 0.0);
          float glint = min(pow(nh, 1400.0) * 22.0, 1.6) + pow(nh, 260.0) * 0.07;
          float cloud = cloudShade(vP.xz);
          vec3 glitter = uSunCol * glint * cloud * smoothstep(0.0, 0.05, uSun.y);
          vec3 out1 = c * a + glitter;
          // sunlight that enters the back of a wave comes out green at its front
          if (sea > 0.01) out1 += uDeepLit * vec3(0.55, 1.25, 1.0) * uSunCol.g * 0.5 * pow(max(-dot(vec3(e.x, 0.0, e.z), uSun), 0.0), 2.0) * smoothstep(0.05, 0.55, vP.y + 0.25) * clamp(length(s) * 1.6, 0.0, 1.0) * sea * (1.0 - a) * exp(-far * 0.015);
          // thin colours of oil
          float od = distance(vP.xz, uSpill.xy) + (texture(uNoise, vP.xz * 0.05).r - 0.5) * uSpill.z;
          float oil = uSpill.w * smoothstep(uSpill.z, uSpill.z * 0.55, od);
          if (oil > 0.01) {
            float film = texture(uNoise, vP.xz * 0.09 + n.xz * 0.2 + uTime * 0.004).r * 5.0 + texture(uNoise, vP.xz * 0.33).g * 1.2 + face * 1.6;
            vec3 rain = mix(vec3(0.5), 0.5 + 0.5 * cos(6.2832 * (film + vec3(0.0, 0.33, 0.67))), 0.34);
            out1 = mix(out1, light * (0.03 + rain * 0.20) * (0.5 + f), oil * 0.62);
            a = mix(a, 0.82, oil * 0.7);
          }
          // duckweed gathers where the water stands still, and parts round whatever moves
          if (uScum > 0.01) {
            float still = texture(uNoise, vP.xz * 0.019 + 0.37).r * 0.7 + texture(uNoise, vP.xz * 0.11).r * 0.3;
            float weed = smoothstep(0.52, 0.62, still + smoothstep(0.7, 0.1, depth) * 0.05 + (texture(uNoise, vP.xz * 0.63).g - 0.5) * 0.16) * uScum;
            for (int i = 0; i < 8; i += 1) { vec4 p = uPushW[i]; if (p.w > 0.0) weed *= smoothstep(p.w * 0.6, p.w * 1.5, length(vP.xz - p.xz)); }
            vec2 q = vP.xz * 58.0;
            vec4 leafy = texture(uNoise, q * 0.045 + rip * 0.02);
            float dots = smoothstep(0.42, 0.50, leafy.g + (weed - 0.5) * 0.5);
            float cover = weed * mix(0.35 + 0.65 * smoothstep(0.30, 0.62, texture(uNoise, vP.xz * 1.9).g + weed * 0.12), dots, smoothstep(16.0, 5.0, far));
            cover = clamp(cover - smoothstep(0.02, 0.10, length(rip)) * 0.8, 0.0, 1.0);
            vec3 g = mix(vec3(0.040, 0.075, 0.012), vec3(0.090, 0.135, 0.026), leafy.a * 0.6 + leafy.r * 0.4);
            float sh = shadowAt(vP, vec3(0.0, 1.0, 0.0)) * cloud;
            vec3 w = g * (uUp + uSunCol * max(uSun.y, 0.0) * sh * 0.8);
            out1 = mix(out1, w, cover * 0.94);
            a = mix(a, 1.0, cover * 0.94);
          }
          // foam: at the edge of the sand, on breaking crests, and round splashes
          float froth = 0.0;
          if (sea > 0.01) {
            float lace = texture(uNoise, vP.xz * 0.23 + vec2(uTime * 0.02, 0.0)).b * 0.7 + texture(uNoise, vP.xz * 0.71 - vec2(uTime * 0.03, 0.0)).b * 0.6;
            float edge = smoothstep(0.17, 0.0, depth);
            // lines of surf that run up the beach, broken by noise
            float line = fract((vP.x * 0.052 + uTime * 0.105 + texture(uNoise, vP.xz * vec2(0.004, 0.009)).r * 3.2));
            float broken = smoothstep(0.34, 0.56, texture(uNoise, vec2(vP.x * 0.012 + uTime * 0.006, vP.z * 0.021)).r + 0.12 * sea);
            float shoal = smoothstep(1.75, 0.85, depth) * smoothstep(0.02, 0.2, depth);
            // a sharp front that rolls in, and lace left on the water behind it
            float crest = smoothstep(0.0, 0.035, line) * smoothstep(0.17, 0.05, line) * shoal * broken;
            float trail = smoothstep(0.05, 0.12, line) * smoothstep(0.85, 0.15, line) * shoal * (0.35 + 0.65 * broken);
            float web = smoothstep(0.30, 0.62, lace);
            froth = clamp(edge * (0.45 + 0.55 * web) + crest * (0.7 + 0.5 * web) + trail * web * 0.75, 0.0, 1.0) * min(sea * 1.25, 1.0);
          }
          froth = max(froth, smoothstep(0.10, 0.30, length(rip)) * 0.45);
          out1 = mix(out1, light * 0.62, froth * 0.9);
          a = mix(a, 1.0, froth * 0.9);
          float rim = smoothstep(0.0, 0.035, depth);
          out1 = veil(out1 / max(a, 0.02), vec3(vP.x, max(vP.y, topAt(vP.xz) + 0.001), vP.z)) * max(a, 0.02);
          gl_FragColor = vec4(out1, a) * rim;
        }`,
    });
    this.tiles = new Tiles(patch(16, false), material, 420);
    this.tiles.fine = place.water.waves ? 2.2 : 1.2;
    U.uOpen.value = water.open ?? 20;
    U.uFlow.value.set(...water.flow ?? [0.02, 0.01]);
    this.mesh = this.tiles.mesh;
    this.mesh.renderOrder = 10;
    // the lowest land in every block of 16 m tells where there is water at all
    const n = SIZE / 16;
    this.low = new Float32Array(n * n).fill(1e9);
    land.heights.forEach((h, i) => { const k = Math.floor(Math.floor(i / SIZE) / 16) * n + Math.floor((i % SIZE) / 16); if (h < this.low[k]) this.low[k] = h; });
    this.wet = (x, z, size) => size > 16 || this.low[Math.min(n - 1, Math.floor(land.fold(z + 8) / 16)) * n + Math.min(n - 1, Math.floor(land.fold(x + 8, true) / 16))] < 0.3 + land.tide;
  }

  /** Returns how far off the nearest water in view is. A mirror only shows what stands behind it. */
  fill(eye, frustum) { this.tiles.fill(eye, frustum, { low: -0.5, high: 0.8, wanted: this.wet }); return this.tiles.nearest; }

  drop(x, z, r, power) { this.ripples?.drop(x, z, r, power); }

  step(renderer, dt, p) {
    const { ripples, uniforms } = this;
    if (!ripples) return;
    ripples.step(renderer, dt, p.x, p.z);
    uniforms.tRipple.value = ripples.targets[0].texture;
    uniforms.uRippleAt.value.set(ripples.centre.x, ripples.centre.y, WIDE, 1);
  }

  /** Draws the world as the water sees it. */
  mirror(renderer, scene, eye, width, height, hide) {
    const { camera, target, matrix } = this;
    const k = this.mirrorSize;
    const [w, h] = [Math.max(16, Math.round(width * k)), Math.max(16, Math.round(height * k))];
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    const p = eye.position;
    const look = new THREE.Vector3(0, 0, -1).applyQuaternion(eye.quaternion).add(p);
    camera.position.set(p.x, -p.y, p.z);
    camera.up.set(0, 1, 0);
    camera.lookAt(look.x, -look.y, look.z);
    camera.projectionMatrix.copy(eye.projectionMatrix);
    camera.projectionMatrixInverse.copy(eye.projectionMatrixInverse);
    camera.updateMatrixWorld();
    matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    const shown = hide.map((o) => o.visible);
    hide.forEach((o) => { o.visible = false; }); // eslint-disable-line no-param-reassign
    U.uClip.value = -0.01;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    U.uClip.value = -1000;
    hide.forEach((o, i) => { o.visible = shown[i]; }); // eslint-disable-line no-param-reassign
  }
}
/** Height of the sea at a spot, the same sum as in the shaders. */
export function seaHeight(x, z, depth) {
  const k = U.uSwell.value;
  if (k < 0.01) return 0;
  const t = U.uTime.value;
  const s = (a, b, v) => { const q = Math.min(1, Math.max(0, (v - a) / (b - a))); return q * q * (3 - 2 * q); };
  const from = U.uOpen.value;
  const open = s(0, 2.6, depth) * s(from, from + 60, x);
  const a = Math.sin(x * 0.20 + z * 0.03 + t * 1.05) * 0.30 + Math.sin(x * 0.31 - z * 0.07 + t * 1.5 + 1) * 0.16 + Math.sin(x * 0.11 + z * 0.13 + t * 0.8 + 2) * 0.18;
  const wash = Math.sin(t * 0.55 + Math.sin(z * 0.05) * 1.6) * 0.10 * s(from, from + 30, x) * (1 - open);
  return (a * open + wash) * k;
}
