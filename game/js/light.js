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

/** Light gathered by waves into bright lines, as on the floor of a pool: many small beams are bent by a wavy surface and counted where they land. r: a fine sharp net for the shallows, g: a wide soft one for the deep. Even light is 51 of 255. */
function makeNet(size = 256) {
  const rnd = random(21);
  const data = new Uint8Array(size * size * 4);
  const beams = size * 2;
  [[18, 4, 9, 0.8, 1], [10, 2, 5, 0.7, 6]].forEach(([count, low, high, bend, blur], channel) => {
    let lit = new Float32Array(size * size);
    const [u, v] = [new Float32Array(beams * beams), new Float32Array(beams * beams)];
    const far = (bend * size) / 6.2832 / Math.sqrt(count / 2);
    for (let w = 0; w < count; w += 1) {
      const turn = rnd() * 6.2832;
      const f = low + rnd() * (high - low);
      const [a, b, p] = [Math.round(Math.cos(turn) * f), Math.round(Math.sin(turn) * f), rnd() * 6.2832];
      const k = far / Math.max(1, a * a + b * b);
      const wave = (fn, n, start) => Float32Array.from({ length: beams }, (_, i) => fn((n * i * 6.2832) / beams + start));
      const [cx, sx, cy, sy] = [wave(Math.cos, a, p), wave(Math.sin, a, p), wave(Math.cos, b, 0), wave(Math.sin, b, 0)];
      for (let y = 0, i = 0; y < beams; y += 1) for (let x = 0; x < beams; x += 1, i += 1) { const c = (cx[x] * cy[y] - sx[x] * sy[y]) * k; u[i] += c * a; v[i] += c * b; }
    }
    const m = size - 1; // the size is a power of two, so this folds a place back into the tile
    for (let y = 0, i = 0; y < beams; y += 1) {
      for (let x = 0; x < beams; x += 1, i += 1) {
        const [px, py] = [x / 2 + u[i] + size, y / 2 + v[i] + size];
        const [x0, y0] = [Math.floor(px), Math.floor(py)];
        const [s, t] = [px - x0, py - y0];
        /* eslint-disable no-bitwise */
        lit[(y0 & m) * size + (x0 & m)] += (1 - s) * (1 - t);
        lit[(y0 & m) * size + ((x0 + 1) & m)] += s * (1 - t);
        lit[((y0 + 1) & m) * size + (x0 & m)] += (1 - s) * t;
        lit[((y0 + 1) & m) * size + ((x0 + 1) & m)] += s * t;
      }
    }
    for (let n = 0; n < blur; n += 1) {
      const old = lit;
      lit = new Float32Array(size * size);
      for (let y = 0, i = 0; y < size; y += 1) for (let x = 0; x < size; x += 1, i += 1) lit[i] = old[i] * 0.36 + (old[y * size + ((x + 1) & m)] + old[y * size + ((x - 1) & m)] + old[((y + 1) & m) * size + x] + old[((y - 1) & m) * size + x]) * 0.16;
    }
    /* eslint-enable no-bitwise */
    for (let i = 0; i < lit.length; i += 1) data[i * 4 + channel] = Math.min(255, (lit[i] / 4) * 51);
  });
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
  uNoise: v(null), uNet: v(null), uShadow: v(null),
  uShadowMat: { value: new THREE.Matrix4() },
  uShadowTexel: v(1 / 2048),
  uPush: { value: Array.from({ length: PUSHERS }, () => new THREE.Vector4(0, -99, 0, 0)) },
  uEye: { value: new THREE.Vector3() }, // where detail is measured from: the eye, or closer to the subject of a long lens
  uGap: { value: new THREE.Vector4(0, 0, 0, 0) }, // the animal you play, and how wide the view of it is kept free of leaves
  // under water: how fast sight fades with every metre, the sun as it stands after the light was bent, and how strong the nets and shafts of light are
  uSight: c3(), uBeam: c3(), uNets: v(),
  uNear: { value: new THREE.Vector2(0, 1) }, // how far the animal you play is from the eye, and how much of the water in between counts
  uRays: v(4), // how many layers the shafts of light are made of
  uSkin: v(), // height of the surface above the eye
  uFlow: { value: new THREE.Vector2() }, // the current, metres a second
  uOpen: v(20), // where the open sea begins (x)
  uFloor: c3(), // colour of the ground under water, for its mirror picture and for sand that is stirred up
  uSpill: { value: new THREE.Vector4(0, 0, 1, 0) }, // an oil spill: where, how wide, how strong
  uBurn: v(null), uBurnAt: { value: new THREE.Vector4(0, 0, 1, 0) }, // a planned fire: when it reaches each spot; its corner, 1 / width, and the seconds since it was lit (0: none)
};
U.uNoise.value = makeNoise();
U.uNet.value = makeNet();

export const COMMON = /* glsl */`
precision highp sampler2DShadow;
uniform float uTime, uWet, uFog, uMist, uCloud, uClip, uUnder, uDay, uSwell, uShadowTexel, uRain, uNets, uSkin, uOpen;
uniform vec3 uSun, uSunCol, uUp, uDown, uZenith, uHorizon, uGlow, uDeep, uAbsorb, uDeepLit, uDisk, uSight, uBeam, uFloor;
uniform int uRays;
uniform vec2 uNear, uFlow;
uniform vec4 uWind, uMap, uGap, uBurnAt;
uniform vec3 uEye;
uniform sampler2D uLand, uCover, uNoise, uAerial, uNet, uBurn;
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
  float open = smoothstep(0.0, 2.6, depth) * smoothstep(uOpen, uOpen + 60.0, p.x);
  float a = sin(p.x * 0.20 + p.y * 0.03 + uTime * 1.05) * 0.30 + sin(p.x * 0.31 - p.y * 0.07 + uTime * 1.5 + 1.0) * 0.16 + sin(p.x * 0.11 + p.y * 0.13 + uTime * 0.8 + 2.0) * 0.18;
  float wash = sin(uTime * 0.55 + sin(p.y * 0.05) * 1.6) * 0.10 * smoothstep(uOpen, uOpen + 30.0, p.x) * (1.0 - open);
  return (a * open + wash) * uSwell;
}
// metres of water that dim what we see. Those between the eye and the animal you play count less where the water is cloudy
float waterBetween(float wet) { return min(wet, uNear.x) * uNear.y + max(wet - uNear.x, 0.0); }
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
  vec3 c = (uShadowMat * vec4(p + n * 0.055, 1.0)).xyz;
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
// light gathered into moving nets by the waves above, sharp in the shallows and soft in the deep; 1 where it is even
float netAt(vec3 p, float deep) {
  vec2 q = (p.xz + uBeam.xz / uBeam.y * deep) * 0.29;
  q += (texture(uNoise, q * 0.31 + uTime * 0.012).rg - 0.5) * 0.10;
  vec2 a = texture(uNet, q + uTime * vec2(0.016, 0.009)).rg;
  vec2 b = texture(uNet, mat2(0.8, 0.6, -0.6, 0.8) * q * 0.83 - uTime * vec2(0.011, -0.014)).rg;
  vec2 c = min(a, b) * 3.0 + (a + b) * 1.6;
  return mix(1.0, mix(c.x, c.y, smoothstep(1.5, 9.0, deep)), 0.95 * exp(-deep * 0.09));
}
vec3 shade(vec3 albedo, vec3 n, vec3 p, float rough, float shine, float ao, float thru, float bright) {
  vec3 e = normalize(cameraPosition - p);
  float nl = dot(n, uSun);
  vec3 sun = uSunCol * bright;
  float deep = topAt(p.xz) - p.y;
  vec3 up = uUp, low = uDown;
  if (deep > 0.0) {
    vec3 through = exp(-deep * uAbsorb);
    float skin = smoothstep(0.0, 0.2, deep); // a film of water changes nothing yet
    // a low sun mostly glances off the surface. Cloudy water spreads the sunlight: less of it comes straight down, more from everywhere
    float spread = 1.0 - exp(-deep * min(uSight.g, uSight.b) * 0.35);
    float net = uNets * smoothstep(0.0, 0.2, deep) * (1.0 - spread);
    up = (up + sun * uSun.y * spread * 0.4) * through;
    low *= through;
    sun *= through * mix(1.0, mix(0.25, 0.82, smoothstep(0.05, 0.5, uSun.y)), skin) * (1.0 - 0.7 * spread) * (net > 0.01 ? mix(1.0, netAt(p, deep), net) : 1.0);
    shine *= 1.0 - 0.7 * skin; // wet things only glisten in the air
  }
  vec3 light = mix(low, up, n.y * 0.5 + 0.5) * ao + sun * max(nl, 0.0);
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
    c += (deep > 0.0 ? uDeepLit : skyBase(vec3(r.x, abs(r.y), r.z))) * fr * (1.0 - rough) * shine * ao;
  }
  return c;
}
// what is seen through water: the thing fades, and light that hangs in the water takes its place, brighter upwards and darker in the deep. d: the way we look, wet: metres of water
vec3 murk(vec3 c, vec3 d, float wet) {
  float eye = max(uSkin - cameraPosition.y, 0.0);
  float w = waterBetween(wet);
  vec3 k = max(uSight - uAbsorb * d.y, uSight * 0.3);
  float sun = max(dot(d, uBeam), 0.0);
  vec3 hang = uDeepLit * (0.82 + 0.5 * sun * sun) * exp(-eye * uAbsorb) * uSight / k * (1.0 - exp(-k * w));
  if (uNets > 0.01) {
    // shafts: the same net again, on sleeves round a line from the eye to the sun, so that every shaft runs straight towards it
    vec2 side = uBeam.xz / uBeam.y;
    vec2 from = cameraPosition.xz + side * eye, way = d.xz - side * d.y;
    float slim = max(length(d - uBeam * dot(d, uBeam)), 0.12);
    float reach = clamp(1.5 / min(uSight.g, uSight.b), 0.7, 12.0);
    float all = 0.0;
    for (int i = 0; i < uRays; i += 1) {
      float far = reach * (0.13 + 1.16 / float(uRays) * float(i)) / slim;
      float deep = eye - d.y * far;
      float beam = textureLod(uNet, (from + way * far) * (0.36 - 0.06 * float(i)) + uTime * vec2(0.014, 0.009) + float(i) * 0.37, 1.6).r * 5.0 - 1.0;
      all += beam * smoothstep(far * 0.6, far * 1.1, wet) * smoothstep(0.0, 0.4, deep) * exp(-max(deep, 0.0) * 0.16);
    }
    hang *= max(1.0 + all * 2.0 / sqrt(float(uRays)) * uNets * (0.09 + 0.28 * sun * sun * sun), 0.4);
  }
  return c * exp(-w * uSight) + hang;
}
// the colour of the water between the eye and a thing, then the haze of the air
vec3 veil(vec3 c, vec3 p) {
  vec3 way = p - cameraPosition;
  float far = length(way);
  if (uUnder > 0.5) {
    float eye = uSkin - cameraPosition.y;
    float high = max(p.y - uSkin, 0.0); // what stands in the air is seen through less water, see seenAt
    return murk(c, way / max(far, 0.001), mix(far, min(far, eye * 1.5), high / (high + max(eye, 0.01))));
  }
  float deep = topAt(p.xz) - p.y;
  if (deep > 0.0) {
    float dip = way.y / max(far, 0.001);
    vec3 t = exp(-deep / sqrt(1.0 - (1.0 - dip * dip) * 0.85) * uAbsorb); // light bends down at the surface, so even far off the way through the water stays short
    c = c * t + uDeepLit * (1.0 - t);
  }
  vec3 d = way / max(far, 0.001);
  float low = exp(-max(min(p.y, cameraPosition.y), 0.0) * 0.35);
  float f = 1.0 - exp(-pow(far * uFog, 1.25) - far * uMist * low);
  vec3 air = skyBase(vec3(d.x, max(d.y, 0.0) * 0.6 + 0.01, d.z));
  return mix(c, air, clamp(f, 0.0, 1.0));
}
`;

/** What moves leaves and blades, for a stiffness of 0 (still) to 1: wind in the air, swell and current under water. And where a thing seems to stand when it is seen from under water. */
export const WIND = /* glsl */`
vec3 windAt(vec3 p, float free) {
  float wet = smoothstep(0.05, -0.15, p.y);
  vec3 o = vec3(0.0);
  if (wet < 1.0) {
    float gust = texture(uNoise, p.xz * 0.012 - uWind.xy * uWind.w * 0.012).r;
    float s = uWind.z * (0.35 + gust * 1.3);
    float w = sin(uTime * 2.1 + p.x * 0.6 + p.z * 0.5) * 0.5 + sin(uTime * 4.7 + p.x * 1.9 - p.z * 1.4) * 0.22;
    o = vec3(uWind.x, -0.12, uWind.y) * s * (0.55 + w * 0.6) * (1.0 - wet);
  }
  if (wet > 0.0) {
    // the swell rolls to and fro and dies out in the deep; the current leans all one way and lets the tips wave
    float swell = sin(p.x * 0.20 + p.z * 0.03 + uTime * 1.05) * 0.9 * min(uSwell, 1.4) * exp(p.y * 0.09);
    vec2 v = uFlow * 3.4 + vec2(1.0, 0.25) * swell + vec2(sin(uTime * 0.9 + p.x * 0.8 + p.z * 0.5 - p.y * 3.0), cos(uTime * 0.7 + p.z * 0.9 - p.x * 0.4 - p.y * 2.6)) * (0.12 + length(uFlow) * 0.7);
    float n = length(v);
    v *= 1.5 / (1.0 + n);
    o += vec3(v.x, -0.32 * n * n / (1.0 + n), v.y) * wet;
  }
  return o * free;
}
// from under water, all that stands high in the air is squeezed into a round window overhead
vec4 seenAt(vec3 p) {
  #if !defined(CAST) && !defined(BAKE)
  float high = p.y - uSkin;
  if (uUnder > 0.5 && high > 0.0) {
    vec3 d = p - cameraPosition;
    float far = length(d);
    float s = length(d.xz) / far / 1.33;
    vec3 bent = vec3(d.x / 1.33, sqrt(1.0 - s * s) * far, d.z / 1.33);
    p = cameraPosition + mix(d, bent, high / (high + max(uSkin - cameraPosition.y, 0.01)));
  }
  #endif
  return projectionMatrix * viewMatrix * vec4(p, 1.0);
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
    this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5 - 0.0001, 0, 0, 0, 1);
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
