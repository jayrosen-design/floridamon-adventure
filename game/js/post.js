// The last step: shade in corners, light in the air, blur of quick movement, glow round bright things, colours like film, and the wobble under water.
import * as THREE from 'three';
import { COMMON, LIGHT, U } from './light.js';
import { clamp } from './util.js';

const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LEVELS = 4;

/** Colours like film, for the finish and for XR, where every material does it at its own end. */
export const GRADE = /* glsl */`
uniform vec3 uShadeTone, uLightTone;
uniform vec2 uPunch;
vec3 film(vec3 x) { x *= 0.80; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 grade(vec3 c) {
  // the brightest colours keep their hue: part of the curve works on the brightness alone
  float l = max(dot(c, vec3(0.3, 0.59, 0.11)), 0.0001);
  vec3 hue = c / l * film(vec3(l));
  c = pow(mix(film(c), min(hue, 1.0), 0.30 * (1.0 - smoothstep(0.6, 3.0, l))), vec3(1.0 / 2.2));
  l = dot(c, vec3(0.3, 0.59, 0.11));
  c *= mix(uShadeTone, uLightTone, smoothstep(0.12, 0.78, l)); // darks and lights each have their colour
  float full = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  c = max(mix(vec3(l), c, 1.0 + (uPunch.x - 1.0) * (1.3 - full)), 0.0); // dull colours gain more than strong ones
  return mix(c, c * c * (3.0 - 2.0 * c), uPunch.y);
}
`;

// How far off everything in the picture is. WebGPU keeps the depth of each of the many samples of a point, and the shader reads the first.
const DEPTH = /* glsl */`
#ifdef MANY
uniform highp sampler2DMS tDepth;
float deepAt(vec2 uv) { return texelFetch(tDepth, ivec2(clamp(uv, 0.0, 0.9999) * uSize), 0).r; }
#else
uniform highp sampler2D tDepth;
float deepAt(vec2 uv) { return texture2D(tDepth, uv).r; }
#endif
uniform vec2 uSize; // of the picture, in points
uniform vec4 uLens; // turns a place in the picture into a direction
uniform vec2 uRange; // nearest and farthest
float farAt(vec2 uv) { return uRange.x * uRange.y / max(uRange.y - deepAt(uv) * (uRange.y - uRange.x), 0.0001); }
vec3 wayAt(vec2 uv) { return vec3((uv * 2.0 - 1.0 + uLens.zw) * uLens.xy, -1.0); }
// what stands at a place, from the eye. Asked for between two points of the picture, it comes from the middle of one: else flat ground would seem to tilt
vec3 thereAt(vec2 uv) { vec2 q = (floor(uv * uSize + 0.25) + 0.5) / uSize; return wayAt(q) * farAt(q); }
`;

// What was worked out at half the size, for one point of the picture: only from neighbours that are as far off as the point itself.
const AIRY = /* glsl */`
uniform sampler2D tAir;
uniform vec2 uAirSize;
uniform vec3 uAirCol;
uniform float airs;
vec3 airy(vec3 c, vec2 uv, float far) {
  if (airs <= 0.0) return c;
  vec2 q = uv * uAirSize - 0.5;
  vec2 f = fract(q);
  vec2 all = vec2(0.0);
  float sum = 0.0;
  for (int i = 0; i < 4; i += 1) {
    vec2 o = vec2(float(i & 1), float(i >> 1));
    vec3 a = texture2D(tAir, (floor(q) + o + 0.5) / uAirSize).rgb;
    vec2 k = mix(1.0 - f, f, o);
    float w = (k.x * k.y + 0.002) / (0.004 + abs(a.g - far) / far);
    all += a.rb * w;
    sum += w;
  }
  all /= sum;
  // corners lose the light of the sky, but not much of that of the sun
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  return c * mix(1.0, mix(all.x, 1.0, 0.65 * smoothstep(0.5, 2.6, l)), airs) + uAirCol * all.y;
}
`;

const AIR = /* glsl */`
${COMMON}
${LIGHT}
${DEPTH}
uniform mat4 uTurn; // from the eye to the world
uniform vec4 uAirs; // looks round each point, steps through the air, how far they go, how strong
varying vec2 vUv;
float grainAt(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  vec3 p = thereAt(vUv);
  float far = -p.z;
  float turn = grainAt(gl_FragCoord.xy);
  // ---- shade where things meet (after McGuire 2012): how much of what lies round a point stands above its surface ----
  float open = 1.0;
  float murky = uUnder > 0.5 ? exp(-far * uSight.g * 1.2) : exp(-far * (uFog * 1.5 + uMist * 3.0)) * smoothstep(90.0, 30.0, far);
  if (murky > 0.02) {
    // the surface itself, from the nearer neighbour on each side, so that edges do not bend it
    vec2 t = 1.0 / uSize;
    vec3 r = thereAt(vUv + vec2(t.x, 0.0)) - p, l = p - thereAt(vUv - vec2(t.x, 0.0));
    vec3 u = thereAt(vUv + vec2(0.0, t.y)) - p, d = p - thereAt(vUv - vec2(0.0, t.y));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
    float wide = clamp(far * 0.13, 0.05, 1.6); // small animals see small corners
    float reach = min(wide / (far * uLens.y * 2.0), 0.16);
    float sum = 0.0;
    for (float i = 0.0; i < uAirs.x; i += 1.0) {
      float k = (i + turn) / uAirs.x;
      float a = k * 43.98 + turn * 6.2831853;
      vec2 uv = vUv + vec2(cos(a) * uLens.y / uLens.x, sin(a)) * reach * max(k, 0.04);
      if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
      vec3 v = thereAt(uv) - p;
      float vv = dot(v, v), vn = dot(v, n) - far * 0.0012 - 0.02 * wide;
      float f = max(1.0 - vv / (wide * wide), 0.0);
      sum += f * f * f * max(vn, 0.0) / (sqrt(vv * wide * 0.35) + 0.02 * wide) * step(0.0, vn);
    }
    open = clamp(1.0 - 1.8 * sum / uAirs.x * murky, 0.0, 1.0);
    open *= mix(open, 1.0, 0.35);
  }
  // ---- light in the air: step by step along the look, whether the sun reaches that spot ----
  float beam = 0.0;
  if (uUnder < 0.5 && uAirs.w > 0.0) {
    vec3 way = mat3(uTurn) * normalize(wayAt(vUv));
    float end = min(far * length(wayAt(vUv)), uAirs.z);
    if (way.y < -0.001) end = min(end, cameraPosition.y / -way.y); // no air below the water
    float s = dot(way, uSun);
    float to = 0.10 + 0.90 * pow(max(s, 0.0), 6.0) + 0.55 * pow(max(s, 0.0), 40.0); // mist throws most light onwards
    float was = 0.0;
    for (float i = 0.0; i < uAirs.y; i += 1.0) {
      float k = (i + turn) / uAirs.y;
      float at = end * k * k;
      vec3 q = cameraPosition + way * at;
      vec4 c = shadowSpot(q, vec3(0.0), 0.0);
      float lit = max(abs(c.x - 0.5), abs(c.y - 0.5)) < 0.495 ? shadowTap(c.xy, c.z, c.w) : 1.0;
      float thick = uFog * 1.6 + 0.0016 + uMist * exp(-max(q.y, 0.0) * 0.35) * (0.4 + 1.2 * textureLod(uNoise, q.xz * 0.035 + uWind.xy * uTime * 0.01 + q.y * 0.05, 0.0).r);
      beam += lit * thick * (at - was);
      was = at;
    }
    beam *= to * uAirs.w * (1.0 - 0.85 * uCloud) * smoothstep(-0.02, 0.10, uDisk.y);
  }
  gl_FragColor = vec4(open, far, beam, 1.0);
}`;

function pass(fragmentShader, uniforms, extra = {}) {
  const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...extra });
  const scene = new THREE.Scene();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { scene, u: uniforms };
}

export default class Post {
  constructor(renderer, quality) {
    this.renderer = renderer;
    this.quality = quality;
    this.open = 1; // how far the eye is opened
    this.keen = 1; // how much less light than a person the animal needs under water
    this.shade = 0; // how much of the sky is hidden by leaves where the eye is
    const small = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const { air } = quality;
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: quality.samples, ...(air && { depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }) });
    if (air) Object.assign(this.main.depthTexture, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.down = Array.from({ length: LEVELS }, small);
    this.up = Array.from({ length: LEVELS - 1 }, small);
    this.shafts = small();
    this.soft = small(); // the shafts once more without the grain of their few steps
    const v = (value) => ({ value });
    this.gain = 1; // how much more light a photo gathers
    this.sum = [small(), small()]; // a photo in the making: the middle of all the pictures taken through different spots of the lens
    // shade and light in the air, at half the size, and twice made smooth
    this.air = [small(), small()];
    this.air.forEach((t) => Object.assign(t.texture, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    const seen = { tDepth: v(this.main.depthTexture), uSize: v(new THREE.Vector2()), uLens: v(new THREE.Vector4()), uRange: v(new THREE.Vector2()) };
    const breath = { tAir: v(this.air[0].texture), uAirSize: v(new THREE.Vector2()), uAirCol: v(new THREE.Vector3()), airs: v(0) };
    const defines = { ...(air && { AIR: 1 }), ...(air && !renderer.isWebGLRenderer && { MANY: 1 }) };
    if (air) {
      this.look = pass(AIR, { ...U, ...seen, uTurn: v(new THREE.Matrix4()), uAirs: v(new THREE.Vector4(...air)) }, { defines });
      this.even = pass(`uniform sampler2D tMap; uniform vec2 texel; varying vec2 vUv;
        void main() { vec4 m = texture2D(tMap, vUv); vec2 all = m.rb; float sum = 1.0;
          for (int i = -3; i <= 3; i += 1) { if (i == 0) continue; vec4 a = texture2D(tMap, vUv + texel * float(i)); float w = exp(-float(i * i) * 0.12 - abs(a.g - m.g) / m.g * 28.0); all += a.rb * w; sum += w; }
          gl_FragColor = vec4(all.x / sum, m.g, all.y / sum, 1.0); }`, { tMap: v(null), texel: v(new THREE.Vector2()) });
    }
    this.seen = seen;
    this.breath = breath;
    this.middle = pass(`uniform sampler2D tMap, tBase; uniform float share; varying vec2 vUv;
      #ifdef AIR
      ${DEPTH}${AIRY}
      #endif
      void main() {
        vec3 c = min(texture2D(tMap, vUv).rgb, vec3(60.0));
        #ifdef AIR
        c = airy(c, vUv, farAt(vUv));
        #endif
        gl_FragColor = vec4(mix(texture2D(tBase, vUv).rgb, c, share), 1.0);
      }`, { tMap: v(null), tBase: v(null), share: v(1), ...(air && { ...seen, ...breath, airs: v(0) }) }, { defines });
    this.bright = pass(`uniform sampler2D tMap; uniform vec2 texel; uniform float floor1; varying vec2 vUv;
      vec3 at(vec2 o) { return min(texture2D(tMap, vUv + o * texel).rgb, vec3(10.0)); }
      void main() { vec3 c = (at(vec2(-1.0, -1.0)) + at(vec2(1.0, -1.0)) + at(vec2(-1.0, 1.0)) + at(vec2(1.0, 1.0))) * 0.25; float b = max(c.r, max(c.g, c.b)); if (floor1 > 0.0) c *= smoothstep(floor1, floor1 * 2.6, b); gl_FragColor = vec4(c, 1.0); }`, { tMap: v(null), texel: v(new THREE.Vector2()), floor1: v(0) });
    this.widen = pass(`uniform sampler2D tMap, tBase; uniform vec2 texel; varying vec2 vUv;
      vec3 at(float x, float y) { return texture2D(tMap, vUv + vec2(x, y) * texel).rgb; }
      void main() { vec3 c = at(-2.0, 0.0) + at(2.0, 0.0) + at(0.0, -2.0) + at(0.0, 2.0) + (at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0)) * 2.0; gl_FragColor = vec4(c / 12.0 + texture2D(tBase, vUv).rgb, 1.0); }`, { tMap: v(null), tBase: v(null), texel: v(new THREE.Vector2()) });
    this.rays = pass(`uniform sampler2D tMap; uniform vec2 sun; varying vec2 vUv;
      void main() { vec2 way = (sun - vUv) / 20.0; vec2 uv = vUv + way * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec3 lit = vec3(0.0); float keep = 1.0;
        for (int i = 0; i < 20; i += 1) { vec3 c = texture2D(tMap, uv).rgb; float o = length(uv - sun); lit += min(c, vec3(4.0)) * keep * exp(-o * o * 6.0); keep *= 0.94; uv += way; }
        gl_FragColor = vec4(lit / 12.0, 1.0); }`, { tMap: v(null), sun: v(new THREE.Vector2()) });
    this.finish = pass(`uniform sampler2D tMap, tBloom, tShafts; uniform float grain, bloom, beam, uTime, uUnder, hurt, fear, blink, sleepy, wash; uniform sampler2D uNoise; uniform vec2 aspect; uniform vec3 tint; varying vec2 vUv;
      ${GRADE}
      #ifdef AIR
      ${DEPTH}${AIRY}
      uniform mat4 uWas; // from the eye to where a still thing stood in the last picture
      uniform vec4 uMover; // the animal you play, seen from the eye, and how large it is
      uniform vec4 uMoved; // how far it moved since then; for how much of that time the film was open
      // the colour of a point while the film was open: what is still smears when the eye moves, the animal that the eye follows does not
      vec3 smeared(vec2 uv, float far) {
        vec3 p = wayAt(uv) * far;
        vec4 was = uWas * vec4(p - uMoved.xyz * smoothstep(uMover.w * 1.5, uMover.w, distance(p, uMover.xyz)), 1.0);
        vec2 way = (uv - (was.xy / was.w * 0.5 + 0.5)) * uMoved.w;
        way *= min(1.0, 0.035 / max(length(way), 0.00001));
        vec3 c = texture2D(tMap, uv).rgb;
        if (was.w <= 0.0 || length(way * uSize) < 0.7) return c;
        float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float sum = 1.0;
        c = min(c, vec3(12.0));
        for (int i = 0; i < 8; i += 1) {
          vec2 q = uv + way * ((float(i) + turn) / 8.0 - 0.5);
          float w = smoothstep(0.72, 0.9, texture2D(tAir, q).g / far); // what stands before it does not smear over it
          c += min(texture2D(tMap, q).rgb, vec3(12.0)) * w;
          sum += w;
        }
        return c / sum;
      }
      #endif
      void main() {
        vec2 uv = vUv;
        if (uUnder > 0.5) uv = 0.5 + (uv - 0.5) * 0.994 + vec2(sin(uv.y * 14.0 + uTime * 1.7), cos(uv.x * 11.0 + uTime * 1.3)) * 0.0028; // never past the edge of the picture
        // water runs off the eye as it comes up, or closes over it
        if (wash > 0.01) uv = 1.0 - abs(1.0 - abs(uv + (texture2D(uNoise, vUv * vec2(1.1, 0.22) + vec2(0.0, uTime * (uUnder > 0.5 ? -0.5 : 0.5))).gr - 0.5) * vec2(0.03, 0.06) * wash)); // mirrored at the edges
        vec2 o = uv - 0.5;
        float edge = dot(o, o);
        #ifdef AIR
        float far = farAt(uv);
        vec3 c = airy(uMoved.w > 0.0 ? smeared(uv, far) : texture2D(tMap, uv).rgb, uv, far);
        #else
        vec3 c = texture2D(tMap, uv).rgb;
        #endif
        c += texture2D(tBloom, uv).rgb * bloom;
        c += texture2D(tShafts, uv).rgb * beam;
        c *= 1.0 - smoothstep(0.16, 0.75, edge) * 0.42;
        c = grade(c * tint);
        c = mix(c, vec3(0.62, 0.05, 0.02), hurt * smoothstep(0.05, 0.42, edge) * 0.7);
        // fear: the edges go dark and the colours fade
        c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(0.98, 0.95, 1.0), fear * 0.35);
        c *= 1.0 - fear * smoothstep(0.06, 0.46, edge) * 0.85;
        // eyelids
        float lid = smoothstep(0.0, 0.06, abs(vUv.y - 0.5) * 2.0 - (1.0 - blink) * 1.35 + 0.18 * (1.0 - cos((vUv.x - 0.5) * 3.0)));
        c *= 1.0 - lid * step(0.001, blink);
        c += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * grain;
        gl_FragColor = vec4(c, 1.0);
      }`, { tMap: v(this.main.texture), tBloom: v(this.up[0].texture), tShafts: v(this.soft.texture), grain: v(0.022), bloom: v(0.5), beam: v(0), uTime: U.uTime, uUnder: U.uUnder, uNoise: U.uNoise, wash: v(0), hurt: v(0), fear: v(0), blink: v(0), sleepy: v(0), aspect: v(new THREE.Vector2()), tint: v(new THREE.Vector3(1, 1, 1)), uShadeTone: U.uShadeTone, uLightTone: U.uLightTone, uPunch: U.uPunch, ...(air && { ...seen, ...breath, uWas: v(new THREE.Matrix4()), uMover: v(new THREE.Vector4()), uMoved: v(new THREE.Vector4()) }) }, { defines });
    this.sun = new THREE.Vector3();
    this.shutter = 0; // for how long the film is open, in seconds; 0: no blur of movement
    this.mover = { at: new THREE.Vector3(), was: new THREE.Vector3(), size: 0 }; // the animal you play
    this.eye = { was: null, view: new THREE.Matrix4(), at: new THREE.Vector3(), turn: new THREE.Quaternion() };
  }

  resize(w, h) {
    if (this.w === w && this.h === h) return;
    Object.assign(this, { w, h });
    const at = (t, k) => t.setSize(Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k)));
    at(this.main, 1);
    this.down.forEach((t, i) => at(t, 2 ** (i + 2)));
    this.up.forEach((t, i) => at(t, 2 ** (i + 2)));
    at(this.shafts, 6);
    at(this.soft, 6);
    if (this.look) this.air.forEach((t) => at(t, 2));
  }

  run(p, target) { this.renderer.setRenderTarget(target); this.renderer.render(p.scene, flat); }

  /** What the eye gets used to: it opens for the dark, not at once, and under water it makes up for some of the red light that is missing. */
  adapt(camera, dt) {
    const { uUnder, uSkin, uAbsorb, uDeepLit, uUp, uSunCol } = U;
    const { tint } = this.finish.u;
    const under = uUnder.value > 0.5;
    const lit = uDeepLit.value;
    const ashore = uUp.value.y * (1 - 0.55 * this.shade) + uSunCol.value.y * 0.5 * (1 - 0.5 * this.shade); // the light on the ground round the eye
    this.open += ((under ? clamp((0.32 * this.keen / Math.max(lit.x, lit.y, lit.z, 0.001)) ** 0.45, 1, 2.4 * this.keen ** 0.1) : clamp((0.9 / ashore) ** 0.45, 1, 2)) - this.open) * Math.min(1, dt * 2.5);
    const deep = under ? Math.max(0, uSkin.value - camera.position.y) : 0;
    tint.value.set(...uAbsorb.value.toArray().map((v) => Math.min(2.6, Math.exp(v * deep * 0.5)) * this.open * this.gain));
  }

  /** Works out the shade in corners and the light in the air for the picture just drawn. */
  breathe(camera) {
    if (!this.look) return;
    const { look, even, air, seen, breath, main } = this;
    const { elements: e } = camera.projectionMatrix;
    seen.uSize.value.set(main.width, main.height);
    seen.uLens.value.set(1 / e[0], 1 / e[5], e[8], e[9]);
    seen.uRange.value.set(camera.near, camera.far);
    breath.uAirSize.value.set(air[0].width, air[0].height);
    breath.uAirCol.value.copy(U.uSunCol.value);
    look.u.uTurn.value.copy(camera.matrixWorld);
    this.run(look, air[0]);
    even.u.tMap.value = air[0].texture; even.u.texel.value.set(1 / air[0].width, 0); this.run(even, air[1]);
    even.u.tMap.value = air[1].texture; even.u.texel.value.set(0, 1 / air[0].height); this.run(even, air[0]);
  }

  /** How the eye and the animal it follows moved since the last picture. */
  follow(camera, dt) {
    const { uWas, uMover, uMoved } = this.finish.u;
    const { eye, mover } = this;
    const at = camera.getWorldPosition(new THREE.Vector3());
    const turn = camera.getWorldQuaternion(new THREE.Quaternion());
    // a cut, or an eye that jumps, leaves no trace
    const still = !eye.was || dt <= 0 || at.distanceTo(eye.at) > 2 + 30 * dt || Math.abs(turn.dot(eye.turn)) < 0.94;
    uMoved.value.set(0, 0, 0, 0);
    if (!still && this.shutter) {
      uWas.value.multiplyMatrices(eye.was, camera.matrixWorld);
      const back = new THREE.Matrix3().setFromMatrix4(camera.matrixWorldInverse);
      const moved = mover.at.clone().sub(mover.was).applyMatrix3(back);
      const seat = mover.at.clone().applyMatrix4(camera.matrixWorldInverse);
      uMover.value.set(seat.x, seat.y, seat.z, mover.size);
      uMoved.value.set(moved.x, moved.y, moved.z, Math.min(1, this.shutter / dt));
    }
    eye.was = eye.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    eye.at.copy(at);
    eye.turn.copy(turn);
    mover.was.copy(mover.at);
  }

  /** Adds what was just drawn as picture i of a photo. */
  gather(i, camera) {
    const { main, middle, sum } = this;
    this.breathe(camera);
    if (middle.u.airs) middle.u.airs.value = 1;
    if (i === 0) sum.forEach((t) => t.setSize(main.width, main.height));
    sum.reverse();
    middle.u.tMap.value = main.texture; middle.u.tBase.value = sum[1].texture; middle.u.share.value = 1 / (i + 1);
    this.run(middle, sum[0]);
  }

  /** The finished photo takes the place of the last picture. */
  develop() { const { main, middle, sum } = this; middle.u.tMap.value = sum[0].texture; middle.u.tBase.value = sum[0].texture; middle.u.share.value = 1; if (middle.u.airs) middle.u.airs.value = 0; this.run(middle, main); sum.forEach((t) => t.setSize(4, 4)); }

  /** photo: the picture is a finished photo, which has its own blur and air. */
  render(camera, dt, photo = false) {
    const { wash } = this.finish.u;
    if (this.look) {
      if (!photo) this.breathe(camera);
      this.breath.airs.value = photo ? 0 : 1;
      this.follow(camera, photo ? 0 : dt);
    }
    if (this.was !== U.uUnder.value) { wash.value = this.was === undefined ? 0 : 1; this.was = U.uUnder.value; }
    wash.value = Math.max(0, wash.value - dt * 2.4);
    this.adapt(camera, dt);
    const { bright, widen, rays, finish, down, up } = this;
    let from = this.main;
    down.forEach((t, i) => { bright.u.tMap.value = from.texture; bright.u.texel.value.set(0.5 / from.width * (i ? 1 : 2), 0.5 / from.height * (i ? 1 : 2)); bright.u.floor1.value = i ? 0 : 0.95; this.run(bright, t); from = t; });
    let last = down[LEVELS - 1];
    for (let i = LEVELS - 2; i >= 0; i -= 1) { widen.u.tMap.value = last.texture; widen.u.tBase.value = down[i].texture; widen.u.texel.value.set(0.6 / last.width, 0.6 / last.height); this.run(widen, up[i]); last = up[i]; }
    const under = U.uUnder.value;
    const s = this.sun.copy(under ? U.uBeam.value : U.uDisk.value);
    const ahead = s.dot(new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion));
    s.multiplyScalar(1000).add(camera.position).project(camera);
    const near = Math.max(0, 1 - Math.max(Math.abs(s.x), Math.abs(s.y)) * 0.55);
    const beam = ahead > 0.1 && U.uDisk.value.y > -0.03 && this.quality.shafts ? near * (under ? 0.5 * U.uNets.value : 0.42 * (1 - U.uCloud.value * 0.8)) : 0;
    finish.u.beam.value = beam;
    if (beam > 0.01) { rays.u.tMap.value = down[0].texture; rays.u.sun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5); this.run(rays, this.shafts); bright.u.tMap.value = this.shafts.texture; bright.u.texel.value.set(0.5 / this.shafts.width, 0.5 / this.shafts.height); bright.u.floor1.value = 0; this.run(bright, this.soft); }
    this.run(finish, null);
  }
}
