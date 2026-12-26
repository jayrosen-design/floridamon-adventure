// Light, water depth and haze: one set of values and shader functions that every surface shares.
import * as THREE from 'three';
import { SIZE } from './land.js';
import { random } from './util.js';

const v = (n = 0) => ({ value: n });
const c3 = () => ({ value: new THREE.Vector3() });
export const PUSHERS = 8;

/** Tiling noise: r large soft shapes, g finer ones, b cells (for light under water), a grain. */
function makeNoise(size = 256) {
  const rnd = random(5);
  const field = (cells, octaves) => {
    const layers = Array.from({ length: octaves }, (_, o) => { const n = cells << o; return { n, t: Float32Array.from({ length: n * n }, () => rnd()) }; }); // eslint-disable-line no-bitwise
    return (x, y) => {
      let s = 0; let all = 0; let k = 1;
      layers.forEach(({ n, t }) => {
        const [u, w] = [(x / size) * n, (y / size) * n];
        const [i, j] = [Math.floor(u), Math.floor(w)];
        let [a, b] = [u - i, w - j];
        a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
        const at = (p, q) => t[(q % n) * n + (p % n)];
        s += k * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
        all += k; k *= 0.55;
      });
      return s / all;
    };
  };
  const [soft, fine] = [field(4, 5), field(16, 4)];
  const dots = Array.from({ length: 36 }, (_, i) => [((i % 6) + rnd()) / 6, (Math.floor(i / 6) + rnd()) / 6]);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1, i += 4) {
      let [d1, d2] = [9, 9];
      dots.forEach(([a, b]) => { let dx = Math.abs(x / size - a); let dy = Math.abs(y / size - b); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); const d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; });
      data[i] = soft(x, y) * 255;
      data[i + 1] = fine(x, y) * 255;
      data[i + 2] = Math.max(0, 1 - (d2 - d1) * 9) * 255;
      data[i + 3] = rnd() * 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size);
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, needsUpdate: true });
  return t;
}

export const U = {
  uTime: v(), uWet: v(), uFog: v(0.002), uMist: v(), uCloud: v(), uClip: v(-1000), uUnder: v(), uDay: v(1), uBow: v(), uFlash: v(), uSwell: v(), uGlowCity: v(), uCell: v(1), uRain: v(),
  uSun: c3(), uSunCol: c3(), uUp: c3(), uDown: c3(), uZenith: c3(), uHorizon: c3(), uGlow: c3(), uDeep: c3(), uAbsorb: c3(), uDeepLit: c3(), uDisk: c3(), uMoon: c3(),
  uWind: { value: new THREE.Vector4(1, 0, 0.4, 0) }, // direction, strength, how far the gusts have moved
  uCity: { value: new THREE.Vector2(1, 0) }, // where the nearest city glows at night
  uMap: { value: new THREE.Vector4(1 / SIZE, 0, 1e9, SIZE) },
  uLand: v(null), uCover: v(null), uAerial: v(null), // height, plants, and colours from the air
  uNoise: v(null), uShadow: v(null),
  uShadowMat: { value: new THREE.Matrix4() },
  uShadowTexel: v(1 / 2048),
  uPush: { value: Array.from({ length: PUSHERS }, () => new THREE.Vector4(0, -99, 0, 0)) },
  uGap: { value: new THREE.Vector4(0, 0, 0, 0) }, // the animal you play, and how wide the view of it is kept free of leaves
  uSpill: { value: new THREE.Vector4(0, 0, 1, 0) }, // an oil spill: where, how wide, how strong
  uBurn: v(null), uBurnAt: { value: new THREE.Vector4(0, 0, 1, 0) }, // a planned fire: when it reaches each spot; its corner, 1 / width, and the seconds since it was lit (0: none)
};
U.uNoise.value = makeNoise();

export const COMMON = /* glsl */`
precision highp sampler2DShadow;
uniform float uTime, uWet, uFog, uMist, uCloud, uClip, uUnder, uDay, uSwell, uShadowTexel, uRain;
uniform vec3 uSun, uSunCol, uUp, uDown, uZenith, uHorizon, uGlow, uDeep, uAbsorb, uDeepLit, uDisk;
uniform vec4 uWind, uMap, uGap, uBurnAt;
uniform sampler2D uLand, uCover, uNoise, uAerial, uBurn;
uniform mat4 uShadowMat;
vec2 mapAt(vec2 p) { p.x = min(p.x, uMap.z); return p * uMap.x + 0.5; }
// 1 where a leaf stands between the eye and the animal you play
float inWay(vec3 p) {
  if (uGap.w <= 0.0) return 0.0;
  vec3 d = uGap.xyz - cameraPosition;
  float t = clamp(dot(p - cameraPosition, d) / dot(d, d), 0.0, 1.0);
  return t > 0.92 ? 0.0 : 1.0 - smoothstep(uGap.w * 0.55, uGap.w, length(p - cameraPosition - d * t));
}
float landAt(vec2 p) { return textureLod(uLand, mapAt(p), 0.0).r; }
// how the colour here differs from the average, as seen from a plane
vec3 tintAt(vec2 p, float much) { return mix(vec3(1.0), textureLod(uAerial, mapAt(p), 0.0).rgb * 2.0, much); }
// the sea: long swells that shorten and break on the beach
float seaAt(vec2 p, float depth) {
  if (uSwell < 0.01) return 0.0;
  float open = smoothstep(0.0, 2.6, depth) * smoothstep(20.0, 80.0, p.x);
  float a = sin(p.x * 0.20 + p.y * 0.03 + uTime * 1.05) * 0.30 + sin(p.x * 0.31 - p.y * 0.07 + uTime * 1.5 + 1.0) * 0.16 + sin(p.x * 0.11 + p.y * 0.13 + uTime * 0.8 + 2.0) * 0.18;
  float wash = sin(uTime * 0.55 + sin(p.y * 0.05) * 1.6) * 0.10 * smoothstep(20.0, 50.0, p.x) * (1.0 - open);
  return (a * open + wash) * uSwell;
}
// seconds since a fire passed here; below 0 where it has yet to come
float burntAt(vec2 p) {
  if (uBurnAt.w <= 0.0) return -999.0;
  vec2 q = (p + (textureLod(uNoise, p * 0.09, 0.0).rg - 0.5) * 3.0 - uBurnAt.xy) * uBurnAt.z;
  return min(q.x, q.y) < 0.0 || max(q.x, q.y) > 1.0 ? -999.0 : uBurnAt.w - textureLod(uBurn, q, 0.0).r;
}
// the height of the water over a spot
float topAt(vec2 p) { return uSwell < 0.01 ? 0.0 : seaAt(p, -landAt(p)); }
`;

export const SKY = /* glsl */`
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.0);
  float s = max(dot(d, uDisk), 0.0);
  vec3 c = mix(uHorizon, uZenith, 1.0 - exp(-h * 4.2));
  return c + uGlow * (pow(s, 5.0) * 0.34 * (1.0 - h * 0.7) + pow(s, 40.0) * 0.5);
}
`;

export const LIGHT = /* glsl */`
uniform sampler2DShadow uShadow;
${SKY}
float shadowAt(vec3 p, vec3 n) {
  vec3 c = (uShadowMat * vec4(p + n * 0.05, 1.0)).xyz;
  vec2 e = abs(c.xy - 0.5);
  float edge = smoothstep(0.5, 0.40, max(e.x, e.y));
  if (edge <= 0.0 || c.z > 1.0) return 1.0;
  float t = uShadowTexel * 1.3;
  float s = texture(uShadow, c) * 0.28 + 0.18 * (texture(uShadow, c + vec3(t, t * 0.4, 0.0)) + texture(uShadow, c + vec3(-t * 0.4, t, 0.0)) + texture(uShadow, c + vec3(-t, -t * 0.4, 0.0)) + texture(uShadow, c + vec3(t * 0.4, -t, 0.0)));
  return mix(1.0, s, edge);
}
// shade of clouds drifting over the land
float cloudShade(vec2 p) {
  float n = texture(uNoise, p * 0.0021 + uWind.xy * uTime * 0.0016).r;
  return mix(1.0, smoothstep(0.62, 0.36, n + (uCloud - 0.5) * 0.35), smoothstep(0.05, 0.5, uCloud) * 0.72);
}
// light gathered into moving lines by the ripples above
float caustic(vec3 p) {
  vec2 q = p.xz * 0.30 + uSun.xz * p.y * 0.3;
  float a = texture(uNoise, q + vec2(uTime * 0.021, uTime * 0.013)).b;
  float b = texture(uNoise, q * 1.31 - vec2(uTime * 0.017, -uTime * 0.019)).b;
  return min(a, b);
}
vec3 shade(vec3 albedo, vec3 n, vec3 p, float rough, float shine, float ao, float thru, float bright) {
  vec3 e = normalize(cameraPosition - p);
  float nl = dot(n, uSun);
  vec3 sun = uSunCol * bright;
  float deep = topAt(p.xz) - p.y;
  vec3 up = uUp;
  if (deep > 0.0) {
    vec3 through = exp(-deep * uAbsorb);
    float c = caustic(p) * smoothstep(26.0, 6.0, distance(p, cameraPosition));
    sun *= through * (0.55 + 2.6 * c * c * smoothstep(0.0, 0.25, deep) * exp(-deep * 0.5));
    up *= through;
  }
  vec3 light = mix(uDown, up, n.y * 0.5 + 0.5) * ao + sun * max(nl, 0.0);
  vec3 c = albedo * light;
  if (thru > 0.0) c += albedo * vec3(1.1, 1.15, 0.6) * thru * sun * (0.22 + pow(max(-dot(e, uSun), 0.0), 3.0) * 1.3) * clamp(0.55 - nl * 0.6, 0.0, 1.0);
  if (shine > 0.0) {
    vec3 h = normalize(e + uSun);
    float nh = max(dot(n, h), 0.0);
    float a = max(rough * rough, 0.012);
    float d = nh * nh * (a * a - 1.0) + 1.0;
    float f = 0.04 + 0.96 * pow(1.0 - max(dot(e, h), 0.0), 5.0);
    c += sun * max(nl, 0.0) * min(a * a * f / (12.6 * d * d * max(0.08, max(nl, 0.2) * max(dot(n, e), 0.2))), 9.0) * shine;
    vec3 r = reflect(-e, n);
    float fr = 0.03 + 0.55 * pow(1.0 - max(dot(n, e), 0.0), 5.0);
    c += skyBase(vec3(r.x, abs(r.y), r.z)) * fr * (1.0 - rough) * shine * ao;
  }
  return c;
}
// the colour of the water between the eye and a thing, then the haze of the air
vec3 veil(vec3 c, vec3 p) {
  vec3 way = p - cameraPosition;
  float far = length(way);
  if (uUnder > 0.5) {
    float wet = p.y > 0.0 ? far * clamp(-cameraPosition.y / max(p.y - cameraPosition.y, 0.001), 0.0, 1.0) : far;
    vec3 t = exp(-wet * uAbsorb * 0.36);
    return c * t + uDeepLit * (1.0 - t) * 1.25;
  }
  float deep = topAt(p.xz) - p.y;
  if (deep > 0.0) {
    vec3 t = exp(-deep / max(-way.y / far, 0.22) * uAbsorb);
    c = c * t + uDeepLit * (1.0 - t);
  }
  vec3 d = way / max(far, 0.001);
  float low = exp(-max(min(p.y, cameraPosition.y), 0.0) * 0.35);
  float f = 1.0 - exp(-pow(far * uFog, 1.25) - far * uMist * low);
  vec3 air = skyBase(vec3(d.x, max(d.y, 0.0) * 0.6 + 0.01, d.z));
  return mix(c, air, clamp(f, 0.0, 1.0));
}
`;

/** Leaves and blades in the wind: how far a spot is pushed, for a stiffness of 0 (still) to 1. */
export const WIND = /* glsl */`
vec3 windAt(vec3 p, float free) {
  // under the sea the swell pushes everything to and fro
  if (p.y < -0.4 && uSwell > 0.01) { float s = sin(uTime * 0.95 + p.x * 0.09 + p.z * 0.03) + 0.35 * sin(uTime * 1.7 + p.x * 0.31 + p.z * 0.23); return vec3(0.75, -0.2 * abs(s), 0.18) * s * uSwell * free; }
  float gust = texture(uNoise, p.xz * 0.012 - uWind.xy * uWind.w * 0.012).r;
  float s = uWind.z * (0.35 + gust * 1.3);
  float w = sin(uTime * 2.1 + p.x * 0.6 + p.z * 0.5) * 0.5 + sin(uTime * 4.7 + p.x * 1.9 - p.z * 1.4) * 0.22;
  return vec3(uWind.x, -0.12, uWind.y) * s * (0.55 + w * 0.6) * free;
}
`;

export const PUSH = /* glsl */`
uniform vec4 uPush[${PUSHERS}];
vec3 pushAt(vec3 root, float tall) {
  vec3 o = vec3(0.0);
  for (int i = 0; i < ${PUSHERS}; i += 1) {
    vec4 q = uPush[i];
    if (q.w <= 0.0) continue;
    vec2 d = root.xz - q.xz;
    float r = length(d);
    float k = smoothstep(q.w * 1.6, q.w * 0.35, r) * step(abs(root.y - q.y), q.w + 1.4);
    o.xz += d / max(r, 0.02) * k * tall * 0.75;
    o.y -= k * tall * 0.55;
  }
  return o;
}
`;

/** A material in the shared light. The depth twin draws it into the shadow map. */
export function surface({ vertex, fragment, uniforms = {}, side = THREE.FrontSide, extra = {}, defines = {} }) {
  const all = { ...U, ...uniforms };
  const make = (cast) => new THREE.ShaderMaterial({
    uniforms: all, side, defines: { ...defines, ...(cast ? { CAST: 1 } : {}) }, vertexShader: `${COMMON}${WIND}\n${vertex}`, fragmentShader: cast ? `${COMMON}\n${fragment}` : `${COMMON}${LIGHT}\n${fragment}`, ...(cast ? {} : extra),
  });
  const material = make(false);
  material.cast = () => { material.castTwin ??= make(true); return material.castTwin; };
  return material;
}

/** The sun's own camera: a square of ground round the player drawn from above. */
export class Shadow {
  constructor(size) {
    this.size = size;
    const depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    depth.compareFunction = THREE.LessEqualCompare;
    depth.minFilter = THREE.LinearFilter;
    depth.magFilter = THREE.LinearFilter;
    this.target = new THREE.WebGLRenderTarget(size, size, { depthTexture: depth, colorSpace: THREE.NoColorSpace, generateMipmaps: false });
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 260);
    this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5 - 0.0006, 0, 0, 0, 1);
    U.uShadow.value = depth;
    U.uShadowTexel.value = 1 / size;
  }

  aim(focus, sun, reach) {
    const { camera } = this;
    if (camera.right !== reach) { Object.assign(camera, { left: -reach, right: reach, top: reach, bottom: -reach }); camera.updateProjectionMatrix(); }
    camera.position.copy(sun).multiplyScalar(120).add(focus);
    camera.up.set(0, 1, 0);
    camera.lookAt(focus);
    camera.updateMatrixWorld();
    // steps of whole pixels keep the edges of shadows from crawling
    const step = (reach * 2) / this.size;
    const p = focus.clone().applyMatrix4(camera.matrixWorldInverse);
    const m = new THREE.Vector3(p.x - Math.round(p.x / step) * step, p.y - Math.round(p.y / step) * step, 0);
    const o = new THREE.Vector3(0, 0, 0).applyMatrix4(camera.matrixWorldInverse);
    m.set(((o.x % step) + step) % step, ((o.y % step) + step) % step, 0);
    camera.translateX(m.x);
    camera.translateY(m.y);
    camera.updateMatrixWorld();
    U.uShadowMat.value.copy(this.bias).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
  }
}
