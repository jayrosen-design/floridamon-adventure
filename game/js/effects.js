// Small things in the air and in the water: drops, dust, feathers, signs above heads, falling rain, bubbles, stirred up sand, and what drifts in the wind and in the current.
import * as THREE from 'three';
import { COMMON, LIGHT, U } from './light.js';
import { random } from './util.js';
import { seaHeight } from './water.js';

const MOST = 320;
export const SHAPES = { drop: 0, dust: 1, feather: 2, spark: 3, heart: 4, note: 5, sleep: 6, glow: 7, bubble: 8, silt: 9 };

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
        varying vec2 vUv; varying vec4 vL; varying vec3 vDim;
        void main() { vUv = position.xy; vL = look; if (uUnder > 0.5 && (look.x < 0.5 || (look.x < 1.5 && spot.y > 0.0))) vL.y = 0.0; // drops and spray fly in the air
          vDim = spot.y < 0.0 ? exp(spot.y * uAbsorb - waterBetween(uUnder > 0.5 ? distance(spot.xyz, cameraPosition) : 0.0) * uSight) : vec3(1.0);
          vec4 p = viewMatrix * vec4(spot.xyz, 1.0); if (look.x > 7.5) vL.y *= smoothstep(0.2, 1.1, -p.z); float s = sin(look.z), c = cos(look.z); p.xy += mat2(c, s, -s, c) * position.xy * spot.w * vec2(look.x > 1.5 && look.x < 2.5 ? 0.32 : 1.0, 1.0); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `${COMMON}
        varying vec2 vUv; varying vec4 vL; varying vec3 vDim;
        float box(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
        void main() {
          float r = length(vUv); float a; vec3 c; vec3 day = uUp * 1.3 + uSunCol * 0.22;
          if (vL.x < 0.5) { a = smoothstep(1.0, 0.35, r) * 0.75; c = day * 1.15 + vec3(0.04); }
          else if (vL.x < 1.5) { a = smoothstep(1.0, 0.0, r + (texture2D(uNoise, vUv * 0.14 + vL.z).g - 0.5) * 1.1 * vL.w) * mix(0.34, 0.24, vL.w); c = day * mix(vec3(0.62, 0.53, 0.40), vec3(1.0), vL.w); }
          else if (vL.x < 2.5) { a = smoothstep(1.0, 0.86, r); c = day * mix(vec3(0.95), vec3(0.45, 0.55, 0.65), vL.w); }
          else if (vL.x < 3.5) { a = smoothstep(0.5, 0.0, abs(vUv.x * vUv.y) * 9.0 + r * 0.45); c = vec3(1.7, 1.25, 0.45); }
          else if (vL.x < 4.5) { vec2 p = vUv * 1.25; p.y += 0.15; p.x = abs(p.x); float d = length(p - vec2(0.42, 0.33)) - 0.47; d = min(d, box(mat2(0.707, 0.707, -0.707, 0.707) * (p - vec2(0.0, 0.03)), vec2(0.0)) - 0.0); float h = pow(p.x * p.x + p.y * p.y - 0.62, 3.0) - p.x * p.x * p.y * p.y * p.y; a = smoothstep(0.03, -0.02, h); c = vec3(0.95, 0.16, 0.20) * (0.5 + 0.7 * uDay); }
          else if (vL.x < 5.5) { float d = min(length((vUv - vec2(-0.25, -0.55)) * vec2(0.8, 1.0)) - 0.27, min(box(vUv - vec2(0.02, 0.05), vec2(0.055, 0.62)), box(vUv - vec2(0.22, 0.52), vec2(0.22, 0.10)))); a = smoothstep(0.04, -0.02, d); c = vec3(1.0, 0.92, 0.55) * (0.45 + 0.75 * uDay); }
          else if (vL.x > 8.5) { a = smoothstep(1.0, 0.0, r + (texture2D(uNoise, vUv * 0.12 + vL.z).g - 0.5) * 0.9) * mix(0.42, 0.95, vL.w); c = (uUp + uSunCol * uSun.y * 0.6) * mix(uFloor * 0.85, vec3(0.035, 0.022, 0.03), vL.w); } // silt, or with tone 1 the ink of an octopus
          else if (vL.x > 7.5) { float ring = smoothstep(0.55, 0.92, r) * smoothstep(1.0, 0.94, r); a = ring * 0.5 + smoothstep(1.0, 0.9, r) * 0.08 + 0.8 * smoothstep(0.22, 0.08, length(vUv - vec2(-0.32, 0.42))); c = day * (0.75 + 0.5 * vUv.y); }
          else if (vL.x > 6.5) { a = exp(-r * r * 5.0) * smoothstep(1.0, 0.7, r); c = mix(vec3(3.4, 3.1, 0.55), vec3(0.5, 2.2, 3.4), vL.w); }
          else { float d = min(min(box(vUv - vec2(0.0, 0.6), vec2(0.5, 0.09)), box(vUv - vec2(0.0, -0.6), vec2(0.5, 0.09))), box(mat2(0.70, -0.71, 0.71, 0.70) * vUv, vec2(0.68, 0.09))); a = smoothstep(0.05, -0.02, d); c = vec3(0.8, 0.9, 1.1) * 0.8; }
          a *= vL.y;
          if (a < 0.01) discard;
          gl_FragColor = vec4(c * vDim, a * max(vDim.g, vDim.b));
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

    // what drifts in the water: a box round the eye that is carried by the current and rocked by the swell
    const m = { high: 900, mid: 600, low: 350 }[quality.name];
    const motes = new THREE.InstancedBufferGeometry();
    motes.setAttribute('position', g.getAttribute('position'));
    motes.setIndex(g.index);
    motes.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: m * 4 }, () => Math.random()), 4));
    motes.instanceCount = m;
    this.motes = new THREE.Mesh(motes, new THREE.ShaderMaterial({
      uniforms: U,
      transparent: true,
      depthWrite: false,
      vertexShader: `${COMMON}
        attribute vec4 seed; varying vec2 vUv; varying vec4 vC;
        void main() {
          vUv = position.xy;
          float dim = min(uSight.g, uSight.b);
          vec3 box = vec3(1.0, 0.6, 1.0) * clamp(1.8 / dim, 3.0, 9.0);
          float swell = sin(cameraPosition.x * 0.20 + uTime * 1.05) * 0.30 * uSwell * exp(cameraPosition.y * 0.09);
          vec3 p = seed.xyz * box + vec3(uFlow.x, -0.008 - 0.02 * seed.w, uFlow.y) * uTime + vec3(swell, 0.0, swell * 0.25);
          p += sin(uTime * (0.25 + seed.yzx * 0.4) + seed.zxy * 40.0) * 0.07;
          vec3 low = cameraPosition - box * 0.5;
          p = low + mod(p - low, box);
          float d = length(p - cameraPosition);
          float deep = uSkin - p.y;
          float size = 0.0010 + 0.0024 * pow(seed.w, 6.0);
          float wide = max(size, d * 0.0011); // never finer than a pixel, but fainter
          vec3 side = abs(p - cameraPosition) / box * 2.0;
          vec2 q = (p.xz + uBeam.xz / uBeam.y * deep) * 0.29 + uTime * vec2(0.016, 0.009);
          float beam = mix(1.0, textureLod(uNet, q, 1.0).r * 5.0, uNets * 0.8);
          vC.rgb = (uUp + uSunCol * uSun.y * beam) * vec3(0.62, 0.60, 0.52) * exp(-max(deep, 0.0) * uAbsorb - waterBetween(d) * uSight);
          vC.a = (size * size) / (wide * wide) * smoothstep(0.12, 0.5, d) * smoothstep(1.0, 0.8, max(side.x, max(side.y, side.z))) * step(0.03, deep) * step(landAt(p.xz), p.y) * 0.5;
          vec4 v = viewMatrix * vec4(p, 1.0);
          v.xy += position.xy * wide;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: 'varying vec2 vUv; varying vec4 vC; void main() { gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(1.0, 0.2, length(vUv))); }',
    }));
    this.motes.frustumCulled = false;
    this.motes.renderOrder = 19;

    // what drifts in the air: pollen and dust that shine in the sun, seeds with their down, and leaves that fall under trees
    const k = { high: 1100, mid: 500, low: 0 }[quality.name];
    const rnd = random(77);
    const air = new THREE.InstancedBufferGeometry();
    air.setAttribute('position', g.getAttribute('position'));
    air.setIndex(g.index);
    air.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: Math.max(k, 1) * 4 }, () => rnd()), 4));
    air.instanceCount = k;
    this.air = new THREE.Mesh(air, new THREE.ShaderMaterial({
      uniforms: U,
      transparent: true,
      depthWrite: false,
      vertexShader: `${COMMON}${LIGHT}
        attribute vec4 seed; varying vec2 vUv; varying vec4 vC; varying float vKind;
        void main() {
          vUv = position.xy;
          float leaf = step(seed.w, 0.05), down = step(0.05, seed.w) * step(seed.w, 0.09); // the rest is pollen
          float wide = clamp(distance(cameraPosition, uGap.xyz) * 2.6, 3.0, 16.0);
          vec3 box = mix(vec3(wide, wide * 0.5, wide), vec3(18.0, 9.0, 18.0), max(leaf, down));
          vec3 way = vec3(uWind.x, 0.0, uWind.y) * (0.10 + uWind.z * mix(0.55, 0.9, leaf));
          vec3 p = seed.xyz * box + way * uTime + vec3(0.0, mix(mix(-0.015, 0.02, seed.x), -0.55 - 0.3 * seed.z, leaf), 0.0) * uTime;
          p += sin(uTime * (0.35 + seed.yzx * 0.8) + seed.zxy * 40.0) * mix(0.06, 0.35, leaf);
          vec3 low = cameraPosition - box * vec3(0.5, 0.45, 0.5);
          p = low + mod(p - low, box);
          vec3 to = p - cameraPosition;
          float d = length(to);
          vec3 side = abs(to) / box * 2.0;
          float size = mix(mix(0.0006 + 0.0012 * seed.x * seed.x, 0.006 + 0.004 * seed.x, down), 0.016 + 0.02 * seed.x, leaf);
          float seenAs = max(size, d * 0.0010); // never finer than a pixel, but fainter
          float s = max(dot(to / d, uSun), 0.0);
          float lit = shadowTapAt(p);
          vec4 cover = textureLod(uCover, mapAt(p.xz), 0.0);
          vec3 sun = uSunCol * lit;
          vC.rgb = mix(uUp * 0.5 + sun * (0.05 + 0.5 * pow(s, 4.0) + 1.6 * pow(s, 30.0)), (uUp * 0.9 + sun * (0.35 + 0.8 * pow(s, 3.0))) * mix(vec3(0.42, 0.30, 0.09), vec3(0.24, 0.12, 0.05), seed.y), leaf);
          vC.a = min(1.0, (size * size) / (seenAs * seenAs) * mix(3.0, 1.0, leaf)) * smoothstep(0.25, 0.9, d) * smoothstep(1.0, 0.8, max(side.x, max(side.y, side.z)));
          vC.a *= step(max(landAt(p.xz), 0.0) + 0.02, p.y) * (1.0 - uRain) * mix(mix(0.25, 0.9, lit) * uDay, step(seed.z, cover.a * 1.4 - 0.25) * 0.95, leaf);
          vKind = leaf * 2.0 + down;
          vec4 v = viewMatrix * vec4(p, 1.0);
          float turn = seed.x * 40.0 + uTime * mix(0.2, 2.2 * (seed.y - 0.5), leaf);
          vec2 q = position.xy * vec2(1.0, mix(1.0, 0.25 + 0.5 * abs(sin(uTime * (1.5 + seed.z) + seed.y * 9.0)), leaf));
          v.xy += mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q * seenAs;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vC; varying float vKind;
        void main() {
          float r = length(vUv);
          float a = smoothstep(1.0, 0.2, r);
          if (vKind > 1.5) a = smoothstep(0.05, -0.05, abs(vUv.y) - 0.52 * (1.0 - vUv.x * vUv.x) * (1.0 - 0.35 * vUv.x)); // a leaf
          else if (vKind > 0.5) a = smoothstep(0.16, 0.0, r) + 0.45 * smoothstep(1.0, 0.7, r) * smoothstep(0.75, 1.0, abs(cos(atan(vUv.y, vUv.x) * 5.0))); // down
          a *= vC.a;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vC.rgb, a);
        }`,
    }));
    this.air.frustumCulled = false;
    this.air.renderOrder = 18;
    this.group = new THREE.Group();
    this.group.add(this.mesh, this.rain, this.motes, this.air);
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
    if (y === 0 && size > 0.25) this.bubbles(x, -size * 0.2, z, size * 0.6, Math.ceil(n * 0.6));
  }

  /** Air under water, on its way up. */
  bubbles(x, y, z, size, n = 5) { for (let i = 0; i < n; i += 1) { const a = Math.random() * 6.28; const k = Math.random(); this.add('bubble', x + Math.cos(a) * size * k, y - size * Math.random() * 0.8, z + Math.sin(a) * size * k, { size: 0.004 + 0.016 * Math.random() ** 3, vx: Math.cos(a) * 0.06, vy: 0.1, vz: Math.sin(a) * 0.06, fall: -0.9, life: 5, turn: Math.random() * 6 }); } }

  /** Sand or mud stirred up from the ground under water. */
  silt(x, y, z, size, n = 3) { for (let i = 0; i < n; i += 1) { const a = Math.random() * 6.28; this.add('silt', x + Math.cos(a) * size * 0.4, y + size * 0.15, z + Math.sin(a) * size * 0.4, { size: size * 0.4, vx: Math.cos(a) * size * 0.25, vy: size * 0.16, vz: Math.sin(a) * size * 0.25, fall: 0.02, grow: size * 0.4, life: 1.8 + Math.random(), turn: a, strong: 0.8 }); } }

  /** Breath and stirred up sand of the animals under water near the eye. */
  below(dt, eye, life, player) {
    const { land } = life;
    const each = (c, long, mine) => {
      const h = land.height(c.x, c.z);
      if (h > -0.4 || c.y > -0.25 || c.air || Math.hypot(c.x - eye.x, c.z - eye.z) > 14) return;
      const [fx, fz] = [Math.sin(c.yaw) * long * 0.45, Math.cos(c.yaw) * long * 0.45];
      if (c.s.breathes || c.s.wet) {
        // a breath let go now and then, and air that is pressed out of the fur while diving
        c.puff = (c.puff ?? 2 + Math.random() * 6) - dt; // eslint-disable-line no-param-reassign
        if (c.puff <= 0) { c.puff = 5 + Math.random() * 6; this.bubbles(c.x + fx, c.y + long * 0.03, c.z + fz, 0.03 + long * 0.03, 4 + Math.round(Math.random() * 5)); } // eslint-disable-line no-param-reassign
        if (mine && player.hero.low && c.v > 0.5 && Math.random() < dt * 7) this.bubbles(c.x - fx * Math.random(), c.y, c.z - fz * Math.random(), 0.06, 1);
      }
      if (c.y - h < 0.25 + long * 0.12 && c.v > (mine ? 0.9 : 0.8) && Math.random() < dt * 4) this.silt(c.x - fx * 0.6, h, c.z - fz * 0.6, 0.12 + long * 0.13, 2);
    };
    if (!player.ghost) each(player, player.size * (player.hero.front ?? 0.5) * 2, true);
    life.all.forEach((c) => each(c, Math.max(...life.herd.kinds[c.s.id].head.size) * c.size, false));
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
      if (b.shape === 8) { b.vy = Math.min(b.vy, 0.24 + b.size * 5); b.x += Math.sin(b.life * 9 + b.turn) * 0.05 * dt; b.z += Math.cos(b.life * 8 + b.turn) * 0.05 * dt; if (b.y > -0.6 && b.y > seaHeight(b.x, b.z, -land.height(b.x, b.z)) - 0.01) gone = true; }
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
    this.motes.visible = U.uUnder.value > 0.5;
    this.air.visible = !this.motes.visible && this.air.geometry.instanceCount > 0 && U.uRain.value < 0.9;
    this.rain.geometry.instanceCount = Math.round(this.streaks * Math.min(1, U.uRain.value * 1.1));
  }
}
