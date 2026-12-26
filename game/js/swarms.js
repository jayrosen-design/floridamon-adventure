// Small flies in the air: midges that dance in clouds over the water, and mosquitoes low over wet grass. Dragonflies live on them.
// Every fly has a place that can be worked out at any moment, so a hundred of them cost next to nothing, and all are drawn at once.
import * as THREE from 'three';
import { COMMON, LIGHT, U } from './light.js';
import { clamp, random, TAU } from './util.js';

// n: flies in one swarm. wide, tall: how far it spreads (m). rush: how fast they dance. over: how high above the water or the leaves. feed: how much one fills a dragonfly.
export const SMALL = {
  blind_mosquito: { id: 'blind_mosquito', n: 26, wide: 0.55, tall: 0.42, rush: 1.5, over: [0.75, 1.5], feed: 0.075 },
  mosquito: { id: 'mosquito', n: 13, wide: 0.85, tall: 0.22, rush: 0.8, over: [0.3, 0.55], feed: 0.1 },
};
/** Who lives on them. */
export const DRAGONFLIES = ['common_green_darner', 'blue_dasher'];
/** They dance only where a dragonfly is played. */
export const dance = (place) => place.animals.includes(DRAGONFLIES[0]);
const FAR = 30; // how far from the player they are kept
const AGAIN = 75; // seconds until another fly takes the place of one that was eaten

export default class Swarms {
  constructor(life, seed) {
    this.life = life;
    this.rnd = random(seed * 31 + 7); // its own, so that the other animals do the same with or without flies
    this.all = [];
    this.clock = 0; // their own time: it runs slower while a dragonfly aims
    this.pace = 1;
    this.share = 1; // how many are left when people spray
    this.wait = 0;
  }

  /** How many clouds hang round the player: most in the first and the last light, few at noon and at night, none in the rain. */
  want(hour, rain) {
    const edge = Math.max(0, 1 - Math.abs(hour - 6.6) / 2.4, 1 - Math.abs(hour - 18.7) / 2.4);
    return Math.round((4 + 6 * edge) * this.share * clamp(1.4 - rain * 2.8));
  }

  /** Over open water, or over grass that stands wet. */
  gather(player, from) {
    const { life: { land }, life, rnd } = this;
    const s = rnd() < 0.68 ? SMALL.blind_mosquito : SMALL.mosquito;
    const at = land.find(rnd, player.x, player.z, from, FAR * 0.9, (h, x, z) => (s.n > 20 ? h < 0.02 : h > -0.3 && h < 0.7 && land.coverAt(x, z, 0) + land.coverAt(x, z, 1) > 0.3) && !land.clearOf({ x, z }, 0.7) && !this.all.some((o) => Math.hypot(o.x - x, o.z - z) < 5), 30);
    if (!at) return;
    const y = Math.max(at.h, 0) + life.leafAt(at.x, at.z) + rnd.range(...s.over) + s.tall * 0.5;
    const swarm = { s, x: at.x, y, z: at.z, age: 0, left: s.n };
    swarm.flies = Array.from({ length: s.n }, () => ({ s, swarm, alive: true, back: 0, glow: 0, x: at.x, y, z: at.z, vx: 0, vy: 0, vz: 0, a: rnd() * TAU, b: rnd() * TAU, c: rnd() * TAU, k: rnd.range(0.7, 1.3), r: Math.sqrt(rnd()), w: rnd.range(-1, 1) }));
    this.all.push(swarm);
  }

  update(dt, player, hour) {
    this.clock += dt * this.pace;
    this.wait -= dt;
    const want = this.want(hour, player.rain ?? 0);
    if (this.wait <= 0 && this.all.length < want) { this.gather(player, this.clock < 1 ? 3 : 9); this.wait = this.clock < 1 ? 0 : 0.8; }
    for (let i = this.all.length - 1; i >= 0; i -= 1) {
      const w = this.all[i];
      const far = Math.hypot(w.x - player.x, w.z - player.z) > FAR * 1.4;
      // a cloud that was hunted down to a few drifts apart
      if (far || w.left < w.s.n * 0.25 || i >= want + 2) w.over = true;
      w.age = clamp(w.age + (w.over ? -dt : dt) * 0.6);
      if (w.over && w.age <= 0) this.all.splice(i, 1); else this.dance(w, dt);
    }
  }

  /** Up and down and round: each fly keeps to its own loop in the cloud. */
  dance(w, dt) {
    const { s } = w;
    const t = this.clock * s.rush;
    const [cx, cz] = [w.x + 0.25 * Math.sin(t * 0.21 + w.y), w.z + 0.25 * Math.sin(t * 0.17 + w.x)];
    w.left = 0;
    w.flies.forEach((f) => {
      if (!f.alive) { f.back -= dt; if (f.back <= 0) f.alive = true; else return; } // eslint-disable-line no-param-reassign
      w.left += 1;
      const u = t * f.k;
      const [x, y, z] = [cx + s.wide * (f.r * Math.sin(f.a + u * 0.5) + 0.16 * Math.sin(u * 2.3 + f.c)), w.y + s.tall * (f.w * 0.7 + 0.5 * Math.sin(u * 1.9 + f.b)), cz + s.wide * (f.r * Math.cos(f.a * 1.7 + u * 0.42) + 0.16 * Math.sin(u * 2.7 + f.b))];
      if (dt > 0) { const k = 1 / Math.max(dt, 0.001); f.vx = (x - f.x) * k; f.vy = (y - f.y) * k; f.vz = (z - f.z) * k; } // eslint-disable-line no-param-reassign
      f.x = x; f.y = y; f.z = z; // eslint-disable-line no-param-reassign
    });
  }

  /** The cloud nearest to a spot. */
  near(x, z, far) {
    let best = null;
    let d = far;
    this.all.forEach((w) => { const e = Math.hypot(w.x - x, w.z - z); if (!w.over && e < d) { d = e; best = w; } });
    return best;
  }

  eat(f) { f.alive = false; f.back = AGAIN * this.rnd.range(0.7, 1.4); f.glow = 0; } // eslint-disable-line no-param-reassign
}

const MOST = 360;

/** Draws all flies in one go, larger than life, or no one but a dragonfly could see them. */
export class Cloud {
  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.lists = ['spot', 'look'].map((n) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, t); return t; });
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...U, uDot: { value: 0.001 } }, // how wide one point of the screen is at a metre
      transparent: true,
      depthWrite: false,
      vertexShader: `${COMMON}
        attribute vec4 spot, look; // place, beat of its wings; strength, mark, lean, kind
        uniform float uDot;
        varying vec2 vUv; varying vec4 vL; varying vec3 vP; varying float vS;
        void main() {
          vUv = position.xy * (look.y > 0.0 ? 3.0 : 1.0); vL = vec4(look.xy, spot.w, look.w);
          vec4 p = viewMatrix * vec4(spot.xyz, 1.0);
          float size = 0.012, most = max(size, -p.z * uDot * 2.2);
          vS = size / most; // far ones are not smaller than the eye can see, but paler
          float s = sin(look.z), c = cos(look.z);
          p.xy += mat2(c, s, -s, c) * vUv * most;
          vP = spot.xyz;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `${COMMON}${LIGHT}
        varying vec2 vUv; varying vec4 vL; varying vec3 vP; varying float vS;
        float blob(vec2 p, vec2 r) { return smoothstep(1.25, 0.75, length(p / r)); }
        void main() {
          vec2 p = vUv; float x = abs(p.x);
          float body = max(max(blob(p - vec2(0.0, 0.22), vec2(0.17, 0.22)), blob(p - vec2(0.0, -0.28), vec2(0.10, 0.44))), blob(p - vec2(0.0, 0.50), vec2(0.11, 0.10)));
          float legs = smoothstep(0.05, 0.02, abs(length(vec2(x - 0.02, p.y + 0.12)) - 0.5)) * step(p.y, -0.1) * step(x, 0.5) * 0.7;
          float wing = blob(mat2(0.94, 0.34, -0.34, 0.94) * vec2(x - 0.44, p.y - 0.18 - 0.16 * vL.z), vec2(0.42, 0.13 + 0.10 * abs(vL.z))) * 0.55;
          vec3 sky = uUp * 1.2 + uSunCol * 0.2;
          float solid = max(body, legs);
          vec3 c = mix(sky * vec3(0.95, 0.97, 1.0), sky * mix(vec3(0.16, 0.13, 0.09), vec3(0.22, 0.24, 0.12), vL.w), solid / max(solid + wing * 0.6, 0.001));
          float a = max(solid, wing) * mix(0.55, 1.0, vS);
          // the eye of a dragonfly holds on to the one it wants: a fine ring
          float r = length(p);
          float ring = vL.y * smoothstep(0.62, 0.0, abs(r - mix(2.6, 1.7, smoothstep(0.4, 1.0, vL.y))) / max(vS, 0.2) * 1.2);
          c = mix(veil(c, vP), vec3(1.35, 0.78, 0.06) * (0.35 + uDay), ring);
          a = max(a, ring * 0.9) * vL.x;
          if (a < 0.02) discard;
          gl_FragColor = vec4(c, a);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
  }

  draw(swarms, camera, high) {
    const [spot, look] = this.lists.map((l) => l.array);
    let n = 0;
    const put = (f, strength, kind) => {
      if (n >= MOST) return;
      const o = n * 4;
      spot[o] = f.x; spot[o + 1] = f.y; spot[o + 2] = f.z; spot[o + 3] = Math.sin(f.c + n * 2.1 + performance.now() * 0.09);
      look[o] = strength; look[o + 1] = f.glow; look[o + 2] = 0.35 * Math.sin(f.a + swarms.clock * 2.2) + (kind ? 0.2 : 0); look[o + 3] = kind;
      n += 1;
    };
    swarms?.all.forEach((w) => w.flies.forEach((f) => { if (f.alive) put(f, w.age, w.s === SMALL.mosquito ? 0 : 1); }));
    this.mesh.material.uniforms.uDot.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / high;
    this.mesh.visible = n > 0;
    this.mesh.geometry.instanceCount = n;
    if (n) this.lists.forEach((l) => { l.clearUpdateRanges(); l.addUpdateRange(0, n * 4); l.needsUpdate = true; }); // eslint-disable-line no-param-reassign
  }
}
