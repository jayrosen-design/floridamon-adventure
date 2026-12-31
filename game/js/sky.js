// Day and night: where the sun and moon stand, the colours they give, and the dome with clouds, stars and a rainbow.
import * as THREE from 'three';
import { COMMON, LIGHT, U } from './light.js';
import { clamp, lerp, smooth } from './util.js';

// sun height -> zenith, horizon, glow round the sun, sunlight, light from above, light from below
const KEYS = [
  [-0.30, [0.010, 0.019, 0.050], [0.030, 0.046, 0.084], [0.000, 0.000, 0.000], [0.00, 0.00, 0.00], [0.088, 0.122, 0.200], [0.038, 0.052, 0.074]],
  [-0.12, [0.018, 0.030, 0.085], [0.105, 0.072, 0.110], [0.260, 0.095, 0.050], [0.00, 0.00, 0.00], [0.098, 0.122, 0.200], [0.042, 0.048, 0.066]],
  [-0.02, [0.055, 0.095, 0.230], [0.520, 0.270, 0.180], [0.950, 0.360, 0.110], [0.30, 0.10, 0.03], [0.150, 0.150, 0.220], [0.070, 0.056, 0.052]],
  [0.08, [0.095, 0.185, 0.410], [0.720, 0.470, 0.290], [1.050, 0.520, 0.180], [2.10, 1.05, 0.42], [0.250, 0.260, 0.330], [0.120, 0.096, 0.070]],
  [0.25, [0.105, 0.245, 0.560], [0.640, 0.640, 0.620], [0.700, 0.480, 0.260], [2.90, 2.12, 1.30], [0.335, 0.370, 0.420], [0.160, 0.145, 0.100]],
  [0.60, [0.095, 0.255, 0.620], [0.520, 0.680, 0.820], [0.380, 0.330, 0.250], [3.05, 2.66, 2.05], [0.365, 0.430, 0.520], [0.185, 0.180, 0.130]],
  [1.00, [0.090, 0.250, 0.620], [0.500, 0.680, 0.850], [0.330, 0.300, 0.240], [3.10, 2.80, 2.30], [0.375, 0.445, 0.540], [0.195, 0.190, 0.140]],
];
const TILT = 0.352; // how far north the sun stands on 21 May (radians)
const MOON = -0.36; // a full moon in May stays low in the south

const DOME = /* glsl */`
${COMMON}
${LIGHT}
uniform vec3 uMoon;
uniform float uBow, uFlash, uGlowCity;
uniform vec2 uCity;
varying vec3 vDir;
uniform int uLayers;
// how much cloud there is over a place: heaps in loose groups, each with round heads of its own
float heap(vec2 p, vec2 drift) {
  float n = texture(uNoise, p * 0.031 + drift).r * 0.42 + texture(uNoise, p * 0.105 + drift * 1.3 + 0.37).r * 0.62;
  float puffs = texture(uNoise, p * 0.115 + drift * 1.6).g * 0.6 + texture(uNoise, p * 0.31 + drift * 2.1).g * 0.4;
  return n + (abs(puffs - 0.5) * 2.2 - 0.16) * 0.42 + (texture(uNoise, p * 0.9 + drift * 3.0).g - 0.5) * 0.07;
}
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vDir);
  #ifdef PANORAMA
  vec2 turn = (vec2(vDir.xy) - vec2(0.5, 0.0)) * vec2(6.2831853, 1.5707963);
  d = vec3(cos(turn.x) * cos(turn.y), sin(turn.y), sin(turn.x) * cos(turn.y));
  #endif
  vec3 way = d;
  #ifndef PANORAMA
  if (uUnder > 0.5) {
    if (d.y < 0.64) { gl_FragColor = vec4(murk(vec3(0.0), d, 400.0), 1.0); return; } // the distance is water
    d = refract(d, vec3(0.0, -1.0, 0.0), 1.33); // the sky through the round window
    if (d.y <= 0.0) d = normalize(vec3(way.x, 0.01, way.z));
  }
  #endif
  vec3 c = skyBase(d);
  float h = d.y;
  float s = dot(d, uDisk);
  float night = 1.0 - uDay;
  // stars turn slowly round the north
  if (night > 0.02 && h > 0.0) {
    vec3 q = d * 210.0;
    vec3 i = floor(q);
    vec3 f = fract(q) - 0.5;
    float r = hash(i);
    float tw = 0.7 + 0.3 * sin(uTime * (1.0 + r * 3.0) + r * 60.0);
    c += vec3(0.85, 0.92, 1.1) * step(0.985, r) * smoothstep(0.36, 0.0, length(f)) * (r - 0.985) * 70.0 * tw * night * smoothstep(0.0, 0.25, h);
    float band = exp(-pow(dot(d, normalize(vec3(0.5, 0.35, -0.78))) * 3.2, 2.0));
    c += vec3(0.10, 0.12, 0.17) * band * (0.25 + texture(uNoise, d.xz * 0.8).g * 0.6) * night * smoothstep(0.0, 0.4, h) * 0.32;
  }
  float m = dot(d, uMoon);
  if (m > 0.9985 && uMoon.y > -0.1) {
    vec3 r = normalize(cross(uMoon, vec3(0.0, 1.0, 0.0)));
    vec2 k = vec2(dot(d, r), dot(d, cross(r, uMoon))) * 24.0;
    float disk = smoothstep(1.0, 0.94, length(k));
    float seas = texture(uNoise, k * 0.12 + 0.3).r;
    c = mix(c, vec3(0.90, 0.92, 0.86) * (1.25 - smoothstep(0.42, 0.62, seas) * 0.45) * (0.3 + night), disk);
  }
  c += vec3(0.35, 0.42, 0.55) * pow(max(m, 0.0), 260.0) * night * 0.35;
  #ifndef PANORAMA
  c += vec3(26.0, 21.0, 14.0) * smoothstep(0.99955, 0.99985, s) * smoothstep(-0.03, 0.02, uDisk.y) * (1.0 - uCloud * 0.96);
  #endif
  // clouds with a flat foot and round heads: the look goes up through them layer by layer, and each is darker the more cloud lies between it and the sun
  if (h > 0.004) {
    vec2 drift = uWind.xy * uTime * 0.0032;
    float cover = mix(0.50, 0.28, smoothstep(0.0, 0.95, uCloud));
    vec2 toSun = normalize(uDisk.xz + 0.001) * (0.30 + 0.25 * (1.0 - clamp(uDisk.y, 0.0, 1.0)));
    vec3 dark = mix(uHorizon, uUp, 0.55) * mix(0.72, 0.42, uCloud);
    vec3 light = uSunCol * 0.19 + uUp * 0.95 + uGlow * pow(max(s, 0.0), 3.0) * 0.7;
    light *= mix(1.0, 0.42, smoothstep(0.55, 1.0, uCloud));
    float seen = 1.0, body = 0.0;
    // four pixels side by side look at the layers from four heights and share what they saw: as good as four times the layers
    vec2 cell = mod(floor(gl_FragCoord.xy), 2.0);
    float grain = (cell.x * 2.0 + abs(cell.x - cell.y) + fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy * 0.5), vec2(0.06711056, 0.00583715))))) * 0.25;
    vec3 cloud = vec3(0.0);
    float soft = 0.035 + 0.034 / (float(uLayers) * (h + 0.09)); // far away one layer moves the edge further: it is softer there
    for (int i = 0; i < uLayers; i += 1) {
      float up = (float(i) + grain) / float(uLayers);
      vec2 p = d.xz * (1.0 + up * 0.13) / (h + 0.09);
      float n = heap(p, drift);
      float thick = smoothstep(-soft, soft, n - cover - up * up * 0.15 - 0.035);
      if (thick <= 0.0) continue;
      float ahead = heap(p + toSun * 0.5, drift) * 0.6 + heap(p + toSun * 1.4, drift) * 0.4;
      float lit = clamp(0.46 + up * 0.46 + (n - ahead) * 3.6 - max(ahead - cover, 0.0) * 1.3 * (0.6 + uCloud), 0.0, 1.0);
      float a = thick * min(1.0, 2.6 / float(uLayers) * (i == 0 ? 0.5 + grain : 1.0)); // the first layer stands for all below it: without this the grain shows
      cloud += mix(dark, light, lit * lit * (3.0 - 2.0 * lit)) * a * seen;
      seen *= 1.0 - a;
      if (seen < 0.02) break;
    }
    vec4 all = vec4(cloud, seen);
    all -= (cell.x - 0.5) * dFdx(all) * dFdx(cell.x);
    all -= (cell.y - 0.5) * dFdy(all) * dFdy(cell.y);
    cloud = all.rgb;
    seen = all.a;
    body = 1.0 - seen;
    cloud /= max(body, 0.001);
    cloud += uGlow * pow(max(s, 0.0), 10.0) * seen * 1.6; // thin edges before the sun shine
    cloud += vec3(0.75, 0.80, 1.0) * uFlash * (0.4 + texture(uNoise, d.xz / (h + 0.09) * 0.055 + drift).r);
    vec2 high = d.xz / (h + 0.09);
    float wisps = smoothstep(0.52, 0.80, texture(uNoise, high * vec2(0.021, 0.05) + drift * 0.5).g + texture(uNoise, high * 0.09).r * 0.25) * 0.32 * (1.0 - uCloud);
    c = mix(c, light * 1.05, wisps * smoothstep(0.02, 0.2, h));
    c = mix(c, cloud, body * smoothstep(0.004, 0.13, h) * 0.97);
  }
  c = mix(c, mix(uHorizon, uUp, 0.4) * 0.72, smoothstep(0.62, 1.0, uCloud) * 0.55 * smoothstep(-0.1, 0.3, h + 0.2));
  if (uBow > 0.01) {
    float a = degrees(acos(clamp(dot(d, -uDisk), -1.0, 1.0)));
    float k = (a - 40.2) / 2.6;
    vec3 band = clamp(1.0 - abs(vec3(k - 0.82, k - 0.5, k - 0.2)) * 2.6, 0.0, 1.0);
    c += band * band * uBow * 0.30 * smoothstep(-0.02, 0.1, h) * (0.4 + uHorizon) + uBow * 0.03 * step(a, 40.4) * uUp;
  }
  // far city lights on the horizon at night
  c += vec3(0.30, 0.17, 0.07) * uGlowCity * night * exp(-max(h, 0.0) * 9.0) * smoothstep(0.35, 1.0, dot(normalize(d.xz + 0.0001), uCity));
  #ifdef PANORAMA
  c = mix(c, uDown * (1.0 + 0.5 * uDay), smoothstep(0.02, -0.12, h)); // the land below the horizon
  #else
  if (uUnder > 0.5) c = murk(c * 1.4, way, max(uSkin - cameraPosition.y, 0.0) / way.y);
  #endif
  gl_FragColor = vec4(min(c, vec3(40.0)), 1.0);
}`;

export default class Sky {
  constructor() {
    this.sun = new THREE.Vector3();
    this.moon = new THREE.Vector3();
    this.lamp = new THREE.Vector3(0, 1, 0); // whichever of the two lights the land
    const material = new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }', fragmentShader: DOME, side: THREE.BackSide, depthWrite: false });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5; // after everything solid, so hidden sky costs nothing
    // the same sky once more as one picture of all directions, with its whole range of light: things are lit by it and mirror it
    this.panorama = new THREE.WebGLRenderTarget(256, 128, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    U.uEnv.value = this.panorama.texture;
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, defines: { PANORAMA: 1 }, vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: DOME, depthTest: false, depthWrite: false }));
    sheet.frustumCulled = false;
    this.all = new THREE.Scene();
    this.all.add(sheet);
    this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.painted = null;
  }

  /** Paints the panorama anew when the light has changed: clouds drift slowly, so a few times a second is enough. */
  paint(renderer, time) {
    const { uSunCol, uUp, uFlash, uCloud } = U;
    const now = [uSunCol.value.x, uSunCol.value.y, uUp.value.x, uUp.value.z, uCloud.value, uFlash.value * 0.2, this.lamp.x, this.lamp.y];
    if (this.painted && time - this.painted.time < 0.5 && time >= this.painted.time && now.every((v, i) => Math.abs(v - this.painted.now[i]) < 0.012)) return;
    this.painted = { time, now };
    renderer.setRenderTarget(this.panorama);
    renderer.render(this.all, this.flat);
  }

  /** Tells the sky where on Earth it is, so that sun and moon take their true paths. */
  settle({ at: [lat, lon], north, city }) {
    this.lat = (lat * Math.PI) / 180;
    this.north = north;
    U.uCity.value.set(...city);
    this.noon = 13 - (lon + 75) / 15 - 0.058; // clock time, summer time
    const half = (Math.acos((Math.sin(-0.0145) - Math.sin(this.lat) * Math.sin(TILT)) / (Math.cos(this.lat) * Math.cos(TILT))) * 12) / Math.PI;
    this.rise = this.noon - half;
    this.fall = this.noon + half;
  }

  /** Direction to the sun or moon at a clock time. */
  path(out, hour, tilt) {
    const a = ((hour - this.noon) * Math.PI) / 12;
    const [s, c] = [Math.sin(this.lat), Math.cos(this.lat)];
    const up = s * Math.sin(tilt) + c * Math.cos(tilt) * Math.cos(a);
    const east = -Math.cos(tilt) * Math.sin(a);
    const north = c * Math.sin(tilt) - s * Math.cos(tilt) * Math.cos(a);
    const [k, q] = [Math.cos(this.north), Math.sin(-this.north)];
    out.set(east * k + north * q, up, east * q - north * k);
  }

  /** Sets sun, moon and colours for an hour of the day, 0 to 24. */
  set(hour, cloud) {
    this.path(this.sun, hour, TILT);
    this.path(this.moon, hour + 12, MOON);
    const y = this.sun.y - 0.05;
    let i = 1;
    while (i < KEYS.length - 1 && KEYS[i][0] < y) i += 1;
    const [k0, k1] = [KEYS[i - 1], KEYS[i]];
    const t = clamp((y - k0[0]) / (k1[0] - k0[0]));
    const put = (u, n, f = 1) => u.value.set(...[0, 1, 2].map((c) => lerp(k0[n][c], k1[n][c], t) * f));
    const grey = smooth(0.45, 1, cloud);
    put(U.uZenith, 1);
    put(U.uHorizon, 2);
    put(U.uGlow, 3, 1 - grey * 0.85);
    put(U.uSunCol, 4, 1 - grey * 0.86);
    put(U.uUp, 5, 1 + 0.12 * cloud - grey * 0.34);
    put(U.uDown, 6, 1 - grey * 0.2);
    const flat = (u, f) => { const g = (u.value.x + u.value.y + u.value.z) / 3; u.value.set(lerp(u.value.x, g, grey * f), lerp(u.value.y, g, grey * f), lerp(u.value.z, g, grey * f)).multiplyScalar(1 - grey * 0.35); };
    flat(U.uZenith, 0.75);
    flat(U.uHorizon, 0.8);
    U.uDay.value = smooth(-0.16, 0.05, y);
    U.uDisk.value.copy(this.sun);
    U.uMoon.value.copy(this.moon);
    // moonlight takes over once the sun has faded
    const moonlit = smooth(-0.10, -0.24, y);
    if (y > -0.09) this.lamp.copy(this.sun); else { this.lamp.copy(this.moon); U.uSunCol.value.set(0.46, 0.60, 0.86).multiplyScalar(moonlit * smooth(0.02, 0.25, this.moon.y) * (1 - cloud * 0.7)); }
    if (this.lamp.y < 0.07) { this.lamp.y = 0.07; this.lamp.normalize(); }
    U.uSun.value.copy(this.lamp);
    U.uCloud.value = cloud;
    this.day = U.uDay.value;
    // the film: golden light with cool shade while the sun is low, neutral at noon, blue and quiet at night, pale under heavy cloud
    const low = smooth(-0.10, 0.04, y) * (1 - smooth(0.16, 0.5, y)) * (1 - grey);
    const night = 1 - this.day;
    U.uShadeTone.value.set(1 - 0.05 * low - 0.07 * night, 1 - 0.01 * low, 1 + 0.07 * low + 0.10 * night);
    U.uLightTone.value.set(1 + 0.045 * low + 0.01 * (1 - grey), 1, 1 - 0.07 * low - 0.015 * (1 - grey));
    U.uPunch.value.set(1.13 + 0.07 * low - 0.12 * night - 0.06 * grey, 0.26 + 0.05 * low + 0.02 * (1 - grey));
  }
}
