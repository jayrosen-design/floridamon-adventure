// Light, water depth and haze: one set of values and shader functions that every surface shares.
import * as THREE from 'three';
import { SIZE } from './land.js';
import { random } from './util.js';

const v = (n = 0) => ({ value: n });
const c3 = () => ({ value: new THREE.Vector3() });
export const PUSHERS = 8;

/** Tiling noise: r large soft shapes, g finer ones, b cells (for light under water), a grain. In half floats, so that a slope taken from it has no steps. */
function makeNoise(size = 512) {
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
  const crumbs = field(128, 2); // the finest shapes, laid over both
  const data = new Uint16Array(size * size * 4);
  const half = THREE.DataUtils.toHalfFloat;
  for (let y = 0, i = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1, i += 4) {
      let [d1, d2] = [9, 9];
      dots.forEach(([a, b]) => { let dx = Math.abs(x / size - a); let dy = Math.abs(y / size - b); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); const d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; });
      const c = crumbs(x, y) - 0.5;
      data[i] = half(soft(x, y) + c * 0.05);
      data[i + 1] = half(fine(x, y) + c * 0.12);
      data[i + 2] = half(Math.max(0, 1 - (d2 - d1) * 9));
      data[i + 3] = half(rnd());
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, needsUpdate: true });
  return t;
}

/** The finest relief, for whatever is seen from near: crumbs of all sizes with cracks between them. r, g: its slope, b: its height, a: how rough it is. */
function makeFine(size = 512) {
  const rnd = random(33);
  const heights = new Float32Array(size * size);
  [[26, 0.5], [61, 0.3], [128, 0.2]].forEach(([n, much]) => {
    const spots = Float32Array.from({ length: n * n * 3 }, () => rnd());
    for (let y = 0, i = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1, i += 1) {
        const [u, w] = [(x / size) * n, (y / size) * n];
        const [a, b] = [Math.floor(u), Math.floor(w)];
        let [d1, d2, high] = [9, 9, 0];
        for (let q = -1; q <= 1; q += 1) {
          for (let p = -1; p <= 1; p += 1) {
            const k = (((b + q + n) % n) * n + ((a + p + n) % n)) * 3;
            const d = Math.hypot(a + p + spots[k] - u, b + q + spots[k + 1] - w);
            if (d < d1) { d2 = d1; d1 = d; high = spots[k + 2]; } else if (d < d2) d2 = d;
          }
        }
        const s = Math.min(1, (d2 - d1) * 2.2);
        heights[i] += much * (0.35 + 0.65 * high) * s * (2 - s); // a round crumb, steep at its edge
      }
    }
  });
  const data = new Uint8Array(size * size * 4);
  const m = size - 1;
  const at = (x, y) => heights[(y & m) * size + (x & m)]; // eslint-disable-line no-bitwise
  for (let y = 0, i = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1, i += 4) {
      data[i] = Math.max(0, Math.min(255, 127.5 + (at(x + 1, y) - at(x - 1, y)) * 230));
      data[i + 1] = Math.max(0, Math.min(255, 127.5 + (at(x, y + 1) - at(x, y - 1)) * 230));
      data[i + 2] = Math.min(255, at(x, y) * 330);
      data[i + 3] = (0.35 + 0.65 * rnd() * (1 - at(x, y))) * 255;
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
  uMap: { value: new THREE.Vector4(1 / SIZE, 0, 1e9, 0) }, // 1 / width, how far the tide has come up, where the floor of the sea stays the same, and how much of the tide the plants have not followed yet
  uSmall: v(1), // for an eye as low as a crab's: how much nearer blades of grass may stand before it
  uLand: v(null), uCover: v(null), uAerial: v(null), // height, plants, and colours from the air
  uNoise: v(null), uNet: v(null), uShadow: v(null),
  uEnv: v(null), // the whole sky as a picture, see sky.js
  uFine: v(null),
  uMirrorPic: v(null), uMirror: { value: new THREE.Matrix4() }, // what the water mirrors, and where to find it
  uCaster: v(null), // how near to the sun the first thing in its light is
  uShadowMat: { value: new THREE.Matrix4() }, uShadowNear: { value: new THREE.Matrix4() }, // the wide picture of the shadows, and the sharp one round the animal you play
  uShadowTexel: v(1 / 2048),
  uShadowWide: { value: new THREE.Vector4() }, // for both: how quickly shadows grow soft, and how far a surface is lifted out of its own shadow
  uTaps: v(0), // how often a soft shadow looks; 0: the quick kind
  uLayers: v(4), // of clouds
  uShadeTone: { value: new THREE.Vector3(1, 1, 1) }, uLightTone: { value: new THREE.Vector3(1, 1, 1) }, uPunch: { value: new THREE.Vector2(1.13, 0.22) }, // the colours of the film: of dark and light parts; how strong colours and contrast are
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
  uEars: { value: new THREE.Vector4(0, 0, 46, 0) }, // for an animal that sees with its ears: how much of the picture is heard, 1 for an even glow instead of waves, how far a call carries
  uCall: { value: Array.from({ length: 3 }, () => new THREE.Vector4(0, 0, 0, -1)) }, // its last calls: from where, and how far each has come (m)
  uSpill: { value: new THREE.Vector4(0, 0, 1, 0) }, // an oil spill: where, how wide, how strong
  uBurn: v(null), uBurnAt: { value: new THREE.Vector4(0, 0, 1, 0) }, // a planned fire: when it reaches each spot; its corner, 1 / width, and the seconds since it was lit (0: none)
};
U.uNoise.value = makeNoise();
U.uFine.value = makeFine();
U.uNet.value = makeNet();

export const COMMON = /* glsl */`
precision highp sampler2DShadow;
uniform float uTime, uWet, uFog, uMist, uCloud, uClip, uUnder, uDay, uSwell, uShadowTexel, uRain, uNets, uSkin, uOpen, uSmall;
uniform vec3 uSun, uSunCol, uUp, uDown, uZenith, uHorizon, uGlow, uDeep, uAbsorb, uDeepLit, uDisk, uSight, uBeam, uFloor;
uniform int uRays;
uniform vec2 uNear, uFlow;
uniform vec4 uWind, uMap, uGap, uBurnAt, uEars;
uniform vec4 uCall[3];
uniform vec3 uEye;
uniform sampler2D uLand, uCover, uNoise, uAerial, uNet, uBurn;
uniform mat4 uShadowMat, uShadowNear;
uniform vec4 uShadowWide;
vec2 mapAt(vec2 p) { p.x = min(p.x, uMap.z); return p * uMap.x + 0.5; }
// 1 where a leaf stands between the eye and the animal you play
float inWay(vec3 p) {
  if (uGap.w <= 0.0) return 0.0;
  vec3 d = uGap.xyz - cameraPosition;
  float t = clamp(dot(p - cameraPosition, d) / dot(d, d), 0.0, 1.0);
  return t > 0.92 ? 0.0 : 1.0 - smoothstep(uGap.w * 0.55, uGap.w, length(p - cameraPosition - d * t));
}
float landAt(vec2 p) { return textureLod(uLand, mapAt(p), 0.0).r - uMap.y; }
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
uniform sampler2DShadow uShadow; // two pictures side by side: wide, and sharp
uniform sampler2D uEnv;
${SKY}
// the sky all round, softer the rougher the thing is that mirrors it
vec3 envAt(vec3 d, float rough) { return textureLod(uEnv, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5), rough * 5.5).rgb; }
float shadowTap(vec2 q, float z, float side) { return texture(uShadow, vec3((clamp(q.x, 0.001, 0.999) + side) * 0.5, q.y, z)); }
// where a spot lies in the pictures of the shadows; w: 1 in the sharp one
vec4 shadowSpot(vec3 p, vec3 n, float blend) {
  vec3 c = (uShadowNear * vec4(p + n * uShadowWide.w, 1.0)).xyz;
  vec2 e = abs(c.xy - 0.5);
  if (max(e.x, e.y) < 0.46 - 0.06 * blend) return vec4(c, 1.0);
  return vec4((uShadowMat * vec4(p + n * uShadowWide.y, 1.0)).xyz, 0.0);
}
// one quick look
float shadowTapAt(vec3 p) { vec4 c = shadowSpot(p, vec3(0.0), 0.0); return max(abs(c.x - 0.5), abs(c.y - 0.5)) < 0.495 ? shadowTap(c.xy, c.z, c.w) : 1.0; }
float shadowAt(vec3 p, vec3 n) {
  vec4 c = shadowSpot(p, n, 0.0);
  vec2 e = abs(c.xy - 0.5);
  float edge = smoothstep(0.5, 0.40, max(e.x, e.y));
  if (c.w < 0.5 && (edge <= 0.0 || c.z > 1.0)) return 1.0;
  float t = uShadowTexel * 1.3;
  float s = shadowTap(c.xy, c.z, c.w) * 0.28 + 0.18 * (shadowTap(c.xy + vec2(t, t * 0.4), c.z, c.w) + shadowTap(c.xy + vec2(-t * 0.4, t), c.z, c.w) + shadowTap(c.xy + vec2(-t, -t * 0.4), c.z, c.w) + shadowTap(c.xy + vec2(t * 0.4, -t), c.z, c.w));
  return c.w > 0.5 ? s : mix(1.0, s, edge);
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
// what light does inside a thing, set before shade(): how far each colour goes in skin, ears and fins, and how much sun comes through from the other side
vec4 gFlesh = vec4(0.0);
vec3 shade(vec3 albedo, vec3 n, vec3 p, float rough, float shine, float ao, float thru, float bright) {
  vec3 e = normalize(cameraPosition - p);
  float nl = dot(n, uSun);
  vec3 sun = uSunCol * bright;
  vec3 dim = vec3(1.0);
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
    dim = through * mix(1.0, mix(0.25, 0.82, smoothstep(0.05, 0.5, uSun.y)), skin) * (1.0 - 0.7 * spread) * (net > 0.01 ? mix(1.0, netAt(p, deep), net) : 1.0);
    sun *= dim;
    shine *= 1.0 - 0.7 * skin; // wet things only glisten in the air
  }
  else {
    // the side towards the bright part of the sky gets more of its light, and more of its colour
    vec3 side = normalize(vec3(n.x, 0.25 + 0.5 * abs(n.y), n.z));
    vec3 here = envAt(side, 0.9), there = envAt(vec3(-side.x, side.y, -side.z), 0.9);
    up *= mix(vec3(1.0), 2.0 * here / (here + there + 0.001), 0.75);
  }
  // in a hollow light goes to and fro, so that pale things darken less there, and in their own colour
  vec3 open = mix(vec3(ao), pow(vec3(ao), 1.0 - 0.55 * clamp(albedo * 1.6, 0.0, 1.0)), 0.8);
  vec3 light = mix(low, up, n.y * 0.5 + 0.5) * open + sun * max(nl, 0.0);
  vec3 c = albedo * light;
  float back = max(-dot(e, uSun), 0.0);
  if (thru > 0.0) c += albedo * vec3(1.1, 1.15, 0.6) * thru * sun * (0.22 + pow(back, 3.0) * 1.3 + pow(back, 24.0) * 1.2) * clamp(0.55 - nl * 0.6, 0.0, 1.0);
  if (gFlesh.a > 0.0) {
    vec3 k = gFlesh.rgb;
    vec3 w = 0.5 * mix(vec3(k.g), k, 0.2);
    vec3 round1 = max(nl + w, 0.0) / ((1.0 + w) * (1.0 + w)); // the edge of the shade is soft, and a little warm
    float rim = 1.0 - max(dot(n, e), 0.0);
    c += albedo * uSunCol * dim * gFlesh.a * (max(round1 - max(nl, 0.0), 0.0) + k * (0.35 + pow(back, 4.0) * 1.6) * rim * rim * smoothstep(0.35, -0.5, nl));
  }
  if (shine > 0.0) {
    vec3 h = normalize(e + uSun);
    float nh = max(dot(n, h), 0.0);
    float a = max(rough * rough, 0.012);
    float d = nh * nh * (a * a - 1.0) + 1.0;
    float f = 0.04 + 0.96 * pow(1.0 - max(dot(e, h), 0.0), 5.0);
    c += sun * max(nl, 0.0) * min(a * a * f / (12.6 * d * d * max(0.08, max(nl, 0.2) * max(dot(n, e), 0.2))), 9.0) * shine;
    vec3 r = reflect(-e, n);
    // how much of the light all round comes back, for this roughness and this angle (Karis 2014)
    float nv = max(dot(n, e), 0.0);
    vec4 k = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
    float g = min(k.x * k.x, exp2(-9.28 * nv)) * k.x + k.y;
    float fr = 0.04 * (k.z - 1.04 * g) + k.w + 1.04 * g;
    c += (deep > 0.0 ? uDeepLit : envAt(r, rough)) * fr * shine * clamp(pow(nv + ao, exp2(-16.0 * rough - 1.0)) - 1.0 + ao, 0.0, 1.0) * mix(1.0, ao, 0.5);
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
// how an echo looks by the way it has come: pale green close by, blue-green farther off, violet from far away. Gold is kept for what a bat can eat
vec3 echoTone(float d) { return mix(mix(vec3(0.56, 0.96, 0.72), vec3(0.16, 0.76, 0.80), smoothstep(2.0, 14.0, d)), vec3(0.50, 0.40, 1.0), smoothstep(15.0, 46.0, d)); }
// the world as a bat hears it: a call runs out, what it meets throws it back and shines for a moment, with a line at every step of the way, as the lines on a map show a hill. Smooth water throws the call on, away from the bat, and stays dark but for the spot right below; nothing under it answers
vec3 heard(vec3 c, vec3 p) {
  vec3 grey = vec3(0.3, 0.59, 0.11);
  float pale = dot(c, grey), skin = min(pale / max(dot(uUp + uSunCol * 0.4, grey), 0.004), 1.2); // pale and open things stand out
  vec3 hue = mix(vec3(1.0), min(c / max(pale, 0.0001), vec3(2.0)), 0.55); // and keep a little of their own color, so that fur looks warm
  float back = 0.0, front = 0.0, line = 0.0;
  for (int i = 0; i < 3; i += 1) {
    float d = distance(p, uCall[i].xyz), past = uCall[i].w - d;
    float edge = abs(fract(log(d + 1.0) * 3.4) - 0.5), mark = smoothstep(0.13, 0.02, edge) * smoothstep(1.0, 3.0, d);
    if (uEars.y > 0.5) { back = exp(-d * 0.045); line = back * mark; break; }
    if (past < 0.0) continue;
    float k = smoothstep(uEars.z, uEars.z * 0.3, d), wide = 0.35 + d * 0.05;
    float b = k * exp(-past * 0.036);
    back = max(back, b);
    line = max(line, b * mark);
    front = max(front, k * exp(-past * past / (wide * wide)));
  }
  vec3 to = p - uGap.xyz;
  float far = length(to);
  if (p.y < 0.12 && landAt(p.xz) < -0.03) { float below = smoothstep(0.955, 1.0, -to.y / max(far, 0.01)); back *= 0.10 + 1.6 * below; line *= 0.12; front *= 0.25; }
  float other = smoothstep(0.14, 0.25, far); // itself it knows without a call
  vec3 seen = c * mix(vec3(1.0), mix(vec3(2.0), vec3(0.42, 0.42, 0.62), other), uEars.x);
  return seen + echoTone(far) * hue * ((0.17 + skin) * back * 0.50 + (0.25 + skin) * line * 0.30 + (0.25 + skin) * front * 0.55) * (0.6 + 0.4 * other) * uEars.x;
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
  c = mix(c, air, clamp(f, 0.0, 1.0));
  return uEars.x > 0.0 ? heard(c, p) : c;
}
`;

/** For pixels only: soft shadows, and the relief of a surface. */
export const NEAR = /* glsl */`
uniform sampler2D uCaster, uFine;
uniform int uTaps;
float grainAt(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// The sun is a disk: the further off the thing that throws a shadow, the softer its edge. First the shader looks how far off that is, then how much of the disk is hidden.
float softShadowAt(vec3 p, vec3 n) {
  if (uTaps < 1) return shadowAt(p, n);
  float turn = grainAt(gl_FragCoord.xy);
  vec4 c = shadowSpot(p, n, turn);
  vec2 e = abs(c.xy - 0.5);
  float edge = c.w > 0.5 ? 1.0 : smoothstep(0.5, 0.40, max(e.x, e.y));
  if (edge <= 0.0 || c.z > 1.0) return 1.0;
  float wide = c.w > 0.5 ? uShadowWide.z : uShadowWide.x, most = wide * 0.09;
  if (uSmall < 0.5) most = min(most, 0.02); // close to the ground every stem throws a shadow of its own, and a wider look would miss it
  float gap = 0.0, hits = 0.0, few = ceil(float(uTaps) * 0.5), first = uSmall < 0.5 ? 0.0 : 0.5; // the thin shadow of a stem is found at its own spot
  turn *= 6.2831853;
  for (float i = 0.0; i < few; i += 1.0) {
    vec2 q = c.xy + vec2(cos(i * 2.39996 + turn), sin(i * 2.39996 + turn)) * sqrt((i + first) / few) * most;
    float far = c.z - 1.0 + textureLod(uCaster, vec2((clamp(q.x, 0.001, 0.999) + c.w) * 0.5, q.y), 0.0).r;
    if (far > 0.0012) { gap += far; hits += 1.0; }
  }
  float r = max(uShadowTexel * 1.1, min(most, wide * gap / max(hits, 1.0)));
  float s = 0.0;
  for (float i = 0.0; i < float(uTaps); i += 1.0) s += shadowTap(c.xy + vec2(cos(i * 2.39996 + turn), sin(i * 2.39996 + turn)) * sqrt((i + 0.5) / float(uTaps)) * r, c.z, c.w);
  return mix(1.0, s / float(uTaps), edge);
}
#define shadowAt softShadowAt
// Tilts a surface by the relief of the picture that lies on it. slope: metres of height for one whole picture to the right and up
vec3 reliefAt(vec3 n, vec3 p, vec2 uv, vec2 slope) {
  vec3 px = dFdx(p), py = dFdy(p);
  vec2 ux = dFdx(uv), uy = dFdy(uv);
  vec3 r1 = cross(py, n), r2 = cross(n, px);
  float d = dot(px, r1);
  vec3 g = (slope.x * (r1 * ux.x + r2 * uy.x) + slope.y * (r1 * ux.y + r2 * uy.y)) * sign(d) / max(abs(d), 1e-12);
  return normalize(n - g / max(1.0, length(g) / 1.4)); // nothing gets steeper than 55 degrees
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
    uniforms: all, side, defines: { ...defines, ...(cast ? { CAST: 1 } : {}) }, vertexShader: `${COMMON}${WIND}\n${vertex}`, fragmentShader: cast ? `${COMMON}\n${fragment}` : `${COMMON}${LIGHT}${NEAR}\n${fragment}`, ...(cast ? {} : extra),
  });
  const material = make(false);
  material.cast = () => { material.castTwin ??= make(true); return material.castTwin; };
  return material;
}

const FAR = 259; // how deep the sun's cameras look, in metres
const DISK = 0.0065; // how soft a shadow gets with every metre: as wide as the bright middle of the true sun, so that spots of light between leaves stay clear

/** The sun's own cameras: a wide square of ground round the player, and a small sharp one round the animal, drawn from above side by side. */
export class Shadow {
  constructor(size) {
    this.size = size;
    const depth = new THREE.DepthTexture(size * 2, size, THREE.UnsignedIntType);
    depth.compareFunction = THREE.LessEqualCompare;
    depth.minFilter = THREE.LinearFilter;
    depth.magFilter = THREE.LinearFilter;
    this.target = new THREE.WebGLRenderTarget(size * 2, size, { depthTexture: depth, format: THREE.RedFormat, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    this.cameras = [0, 1].map(() => new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1 + FAR));
    U.uShadow.value = depth;
    U.uCaster.value = this.target.texture;
    U.uShadowTexel.value = 1 / size;
  }

  /** near: how far the sharp picture reaches from the animal, 0 for none. */
  aim(focus, sun, reach, mid, near) {
    this.near = near;
    this.place(0, focus, sun, reach, U.uShadowMat.value, 0.0001);
    const wide = (r) => (DISK * FAR) / (2 * r);
    const lift = (r) => (3.3 * r) / this.size;
    U.uShadowWide.value.set(wide(reach), lift(reach), 0, 0);
    if (!near) { U.uShadowNear.value.set(0, 0, 0, 9, 0, 0, 0, 9, 0, 0, 0, 0, 0, 0, 0, 1); return; }
    this.place(1, mid, sun, near, U.uShadowNear.value, 0.00003);
    U.uShadowWide.value.set(wide(reach), lift(reach), wide(near), lift(near));
  }

  place(i, focus, sun, reach, out, bias) {
    const camera = this.cameras[i];
    if (camera.right !== reach) { Object.assign(camera, { left: -reach, right: reach, top: reach, bottom: -reach }); camera.updateProjectionMatrix(); }
    camera.position.copy(sun).multiplyScalar(120).add(focus);
    camera.up.set(0, 1, 0);
    camera.lookAt(focus);
    camera.updateMatrixWorld();
    // steps of whole pixels keep the edges of shadows from crawling
    const step = (reach * 2) / this.size;
    const o = new THREE.Vector3(0, 0, 0).applyMatrix4(camera.matrixWorldInverse);
    camera.translateX(((o.x % step) + step) % step);
    camera.translateY(((o.y % step) + step) % step);
    camera.updateMatrixWorld();
    out.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5 - bias, 0, 0, 0, 1).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
  }

  draw(renderer, scene) {
    const { target, size, cameras, near } = this;
    renderer.setRenderTarget(target);
    renderer.clear();
    const { autoClear } = renderer;
    renderer.autoClear = false; // eslint-disable-line no-param-reassign
    cameras.slice(0, near ? 2 : 1).forEach((camera, i) => {
      target.viewport.set(i * size, 0, size, size);
      target.scissor.set(i * size, 0, size, size);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    });
    renderer.autoClear = autoClear; // eslint-disable-line no-param-reassign
  }
}
