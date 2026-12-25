// Small things in the air: drops, dust, feathers, signs above heads, and falling rain.
import * as THREE from 'three';
import { COMMON, U } from './light.js';

const MOST = 320;
export const SHAPES = { drop: 0, dust: 1, feather: 2, spark: 3, heart: 4, note: 5, sleep: 6, glow: 7 };

export default class Effects {
  constructor(quality) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.lists = ['spot', 'look'].map((n) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, t); return t; });
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: U,
      transparent: true,
      depthWrite: false,
      vertexShader: `${COMMON}
        attribute vec4 spot, look; // place and size; shape, strength, turn, tone
        varying vec2 vUv; varying vec4 vL;
        void main() { vUv = position.xy; vL = look; vec4 p = viewMatrix * vec4(spot.xyz, 1.0); float s = sin(look.z), c = cos(look.z); p.xy += mat2(c, s, -s, c) * position.xy * spot.w * vec2(look.x > 1.5 && look.x < 2.5 ? 0.32 : 1.0, 1.0); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `${COMMON}
        varying vec2 vUv; varying vec4 vL;
        float box(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
        void main() {
          float r = length(vUv); float a; vec3 c; vec3 day = uUp * 1.3 + uSunCol * 0.22;
          if (vL.x < 0.5) { a = smoothstep(1.0, 0.35, r) * 0.75; c = day * 1.15 + vec3(0.04); }
          else if (vL.x < 1.5) { a = smoothstep(1.0, 0.0, r) * 0.34; c = day * mix(vec3(0.62, 0.53, 0.40), vec3(1.0), vL.w); }
          else if (vL.x < 2.5) { a = smoothstep(1.0, 0.86, r); c = day * mix(vec3(0.95), vec3(0.45, 0.55, 0.65), vL.w); }
          else if (vL.x < 3.5) { a = smoothstep(0.5, 0.0, abs(vUv.x * vUv.y) * 9.0 + r * 0.45); c = vec3(1.7, 1.25, 0.45); }
          else if (vL.x < 4.5) { vec2 p = vUv * 1.25; p.y += 0.15; p.x = abs(p.x); float d = length(p - vec2(0.42, 0.33)) - 0.47; d = min(d, box(mat2(0.707, 0.707, -0.707, 0.707) * (p - vec2(0.0, 0.03)), vec2(0.0)) - 0.0); float h = pow(p.x * p.x + p.y * p.y - 0.62, 3.0) - p.x * p.x * p.y * p.y * p.y; a = smoothstep(0.03, -0.02, h); c = vec3(0.95, 0.16, 0.20) * (0.5 + 0.7 * uDay); }
          else if (vL.x < 5.5) { float d = min(length((vUv - vec2(-0.25, -0.55)) * vec2(0.8, 1.0)) - 0.27, min(box(vUv - vec2(0.02, 0.05), vec2(0.055, 0.62)), box(vUv - vec2(0.22, 0.52), vec2(0.22, 0.10)))); a = smoothstep(0.04, -0.02, d); c = vec3(1.0, 0.92, 0.55) * (0.45 + 0.75 * uDay); }
          else if (vL.x > 6.5) { a = exp(-r * r * 5.0) * smoothstep(1.0, 0.7, r); c = vec3(3.4, 3.1, 0.55); }
          else { float d = min(min(box(vUv - vec2(0.0, 0.6), vec2(0.5, 0.09)), box(vUv - vec2(0.0, -0.6), vec2(0.5, 0.09))), box(mat2(0.70, -0.71, 0.71, 0.70) * vUv, vec2(0.68, 0.09))); a = smoothstep(0.05, -0.02, d); c = vec3(0.8, 0.9, 1.1) * 0.8; }
          a *= vL.y;
          if (a < 0.01) discard;
          gl_FragColor = vec4(c, a);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.bits = [];

    // rain: a box of streaks that always surrounds the eye
    const n = { high: 2200, mid: 1200, low: 600 }[quality.name];
    const rain = new THREE.InstancedBufferGeometry();
    rain.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    rain.setIndex([0, 1, 2, 0, 2, 3]);
    rain.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, () => Math.random()), 4));
    rain.instanceCount = n;
    this.streaks = n;
    this.rain = new THREE.Mesh(rain, new THREE.ShaderMaterial({
      uniforms: U,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `${COMMON}
        attribute vec4 seed; varying float vA;
        void main() {
          vec3 box = vec3(18.0, 11.0, 18.0);
          vec3 fall = vec3(uWind.x * uWind.z * 2.6, -9.5 - seed.w * 2.0, uWind.y * uWind.z * 2.6);
          vec3 p = seed.xyz * box + fall * uTime;
          vec3 low = cameraPosition - box * vec3(0.5, 0.42, 0.5);
          p = low + mod(p - low, box);
          vec3 way = normalize(fall);
          vec3 side = normalize(cross(way, p - cameraPosition));
          float d = length(p - cameraPosition);
          float floor1 = max(landAt(p.xz), 0.0);
          p += -way * position.y * (0.42 + seed.w * 0.25) + side * position.x * (0.0022 + d * 0.0006);
          vA = (0.10 + 0.20 * uRain) * (1.0 - position.y * 0.7) * smoothstep(0.4, 1.6, d) * step(floor1, p.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `${COMMON} varying float vA; void main() { gl_FragColor = vec4(uUp * 1.7 + uHorizon * 0.5 + 0.02, vA); }`,
    }));
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 21;
    this.group = new THREE.Group();
    this.group.add(this.mesh, this.rain);
  }

  add(shape, x, y, z, { size = 0.02, vx = 0, vy = 0, vz = 0, fall = 9.8, life = 0.8, grow = 0, turn = 0, spin = 0, tone = 0, strong = 1 } = {}) {
    if (this.bits.length >= MOST) this.bits.shift();
    this.bits.push({ shape: SHAPES[shape], x, y, z, size, vx, vy, vz, fall, life, all: life, grow, turn, spin, tone, strong });
  }

  /** Water thrown up by something of a given size (metres). */
  splash(x, y, z, size, n = 14) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * 6.28;
      const k = Math.random();
      const v = Math.sqrt(size) * (0.8 + k * 1.9);
      this.add('drop', x + Math.cos(a) * size * 0.3, y, z + Math.sin(a) * size * 0.3, { size: Math.min(0.05, size * (0.025 + 0.05 * Math.random())), vx: Math.cos(a) * v * 0.5, vy: v * (0.9 + Math.random()), vz: Math.sin(a) * v * 0.5, life: 1.2 });
    }
  }

  /** Dust, or with tone 1 the white breath of a dolphin. */
  puff(x, y, z, size, n = 6, tone = 0) { for (let i = 0; i < n; i += 1) { const a = Math.random() * 6.28; this.add('dust', x + Math.cos(a) * size * 0.3, y + size * 0.1, z + Math.sin(a) * size * 0.3, { size: size * 0.35, vx: Math.cos(a) * size, vy: size * 0.7, vz: Math.sin(a) * size, fall: 0, grow: size * 1.2, life: 0.9, tone }); } }

  feathers(x, y, z, size, tone) { for (let i = 0; i < 7; i += 1) { const a = Math.random() * 6.28; this.add('feather', x, y, z, { size: 0.05 * size, vx: Math.cos(a) * 0.7, vy: 0.5 + Math.random() * 0.7, vz: Math.sin(a) * 0.7, fall: 0.9, life: 2.4, turn: a, spin: 2 * (Math.random() - 0.5), tone }); } }

  signs(shape, x, y, z, size, n = 3) { for (let i = 0; i < n; i += 1) this.add(shape, x + (Math.random() - 0.5) * size * 2, y + i * size * 0.7, z + (Math.random() - 0.5) * size * 2, { size: size * (0.5 + Math.random() * 0.3), vy: size * 2.2, fall: 0, life: 1.4 + i * 0.25, turn: (Math.random() - 0.5) * 0.5 }); }

  update(dt, land, onDrop) {
    const [spot, look] = this.lists.map((l) => l.array);
    let n = 0;
    for (let i = this.bits.length - 1; i >= 0; i -= 1) {
      const b = this.bits[i];
      b.life -= dt;
      b.vy -= b.fall * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.size += b.grow * dt;
      b.turn += b.spin * dt;
      let gone = b.life <= 0;
      if (b.shape === 0 && b.vy < 0) { const h = land.height(b.x, b.z); if (b.y < Math.max(h, 0)) { gone = true; if (h < 0 && b.size > 0.008) onDrop(b.x, b.z, b.size); } }
      if (gone) this.bits.splice(i, 1);
      else {
        const o = n * 4;
        spot[o] = b.x; spot[o + 1] = b.y; spot[o + 2] = b.z; spot[o + 3] = b.size;
        look[o] = b.shape; look[o + 1] = b.strong * Math.min(1, (b.life / b.all) * 3); look[o + 2] = b.turn; look[o + 3] = b.tone;
        n += 1;
      }
    }
    this.mesh.visible = n > 0;
    this.mesh.geometry.instanceCount = n;
    if (n) this.lists.forEach((l) => { l.clearUpdateRanges(); l.addUpdateRange(0, n * 4); l.needsUpdate = true; }); // eslint-disable-line no-param-reassign
    this.rain.visible = U.uRain.value > 0.03 && !U.uUnder.value;
    this.rain.geometry.instanceCount = Math.round(this.streaks * Math.min(1, U.uRain.value * 1.1));
  }
}
