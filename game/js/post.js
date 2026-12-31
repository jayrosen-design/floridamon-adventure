// The last step: glow round bright things, shafts of sun, colours like film, and the wobble under water.
import * as THREE from 'three';
import { U } from './light.js';
import { clamp } from './util.js';

const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LEVELS = 4;

/** Colours like film, for the finish and for XR, where every material does it at its own end. */
export const GRADE = /* glsl */`
vec3 film(vec3 x) { x *= 0.80; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 grade(vec3 c) {
  c = pow(film(c), vec3(1.0 / 2.2));
  c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.13);
  return mix(c, c * c * (3.0 - 2.0 * c), 0.22);
}
`;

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
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: quality.samples });
    this.down = Array.from({ length: LEVELS }, small);
    this.up = Array.from({ length: LEVELS - 1 }, small);
    this.shafts = small();
    this.soft = small(); // the shafts once more without the grain of their few steps
    const v = (value) => ({ value });
    this.gain = 1; // how much more light a photo gathers
    this.sum = [small(), small()]; // a photo in the making: the middle of all the pictures taken through different spots of the lens
    this.middle = pass(`uniform sampler2D tMap, tBase; uniform float share; varying vec2 vUv;
      void main() { gl_FragColor = vec4(mix(texture2D(tBase, vUv).rgb, min(texture2D(tMap, vUv).rgb, vec3(60.0)), share), 1.0); }`, { tMap: v(null), tBase: v(null), share: v(1) });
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
      void main() {
        vec2 uv = vUv;
        if (uUnder > 0.5) uv = 0.5 + (uv - 0.5) * 0.994 + vec2(sin(uv.y * 14.0 + uTime * 1.7), cos(uv.x * 11.0 + uTime * 1.3)) * 0.0028; // never past the edge of the picture
        // water runs off the eye as it comes up, or closes over it
        if (wash > 0.01) uv = 1.0 - abs(1.0 - abs(uv + (texture2D(uNoise, vUv * vec2(1.1, 0.22) + vec2(0.0, uTime * (uUnder > 0.5 ? -0.5 : 0.5))).gr - 0.5) * vec2(0.03, 0.06) * wash)); // mirrored at the edges
        vec2 o = uv - 0.5;
        float edge = dot(o, o);
        vec3 c = texture2D(tMap, uv).rgb;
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
      }`, { tMap: v(this.main.texture), tBloom: v(this.up[0].texture), tShafts: v(this.soft.texture), grain: v(0.022), bloom: v(0.5), beam: v(0), uTime: U.uTime, uUnder: U.uUnder, uNoise: U.uNoise, wash: v(0), hurt: v(0), fear: v(0), blink: v(0), sleepy: v(0), aspect: v(new THREE.Vector2()), tint: v(new THREE.Vector3(1, 1, 1)) });
    this.sun = new THREE.Vector3();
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

  /** Adds what was just drawn as picture i of a photo. */
  gather(i) {
    const { main, middle, sum } = this;
    if (i === 0) sum.forEach((t) => t.setSize(main.width, main.height));
    sum.reverse();
    middle.u.tMap.value = main.texture; middle.u.tBase.value = sum[1].texture; middle.u.share.value = 1 / (i + 1);
    this.run(middle, sum[0]);
  }

  /** The finished photo takes the place of the last picture. */
  develop() { const { main, middle, sum } = this; middle.u.tMap.value = sum[0].texture; middle.u.tBase.value = sum[0].texture; middle.u.share.value = 1; this.run(middle, main); sum.forEach((t) => t.setSize(4, 4)); }

  render(camera, dt) {
    const { wash } = this.finish.u;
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
