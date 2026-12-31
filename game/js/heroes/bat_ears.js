// A bat sees with its ears: every call runs out as a wave, and whatever sends an echo back shines for a moment. The picture itself is made in light.js (heard); here are the calls, and the insects that glint in them.
// A real call lasts about 15 thousandths of a second (Gillam et al. 2007). These waves are slowed down, or nobody could follow them.
import * as THREE from 'three';
import { COMMON, LIGHT, U } from '../light.js';
import { clamp, damp, lerp, smooth } from '../util.js';
import { gap } from './bat_night.js';

const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const [FAST, FAR, LOUD] = [30, 46, 95]; // how fast a wave runs (m/s), how far a common call carries, and a loud one
const RING = 13; // m/s of the small rings that run to an insect
const WAVES = 3;

/** Sends a call out. */
export function shout(p, far = FAR) {
  p.waves.unshift({ x: p.x, y: p.y, z: p.z, r: 0, far: far * (1 - 0.4 * p.rain) }); // rain drowns echoes
  p.waves.length = Math.min(p.waves.length, WAVES);
}

/** Calls without end, slowly while it looks about, faster and faster the closer it comes to an insect. Here it learns where everything is. */
export function listen(p, dt) {
  const f = p.last?.alive ? p.last : null;
  p.quick = f && !p.perch ? smooth(17, 1.5, gap(p, f)) : 0; // how fast it calls, 0 to 1
  p.callIn -= dt;
  const rests = p.perch || p.down;
  p.waveIn = Math.min(p.waveIn - dt, rests ? 1.4 : 0.95);
  if (p.waveIn <= 0) { p.waveIn = rests ? 1.4 : 0.95; p.callIn = 0; shout(p, rests ? 14 : Math.max(FAR, p.y * 2)); } // high up the calls are longer and lower and carry down to the trees. The picture has its own steady beat and does not flicker, however fast it calls
  if (p.callIn <= 0) {
    p.callIn = f ? lerp(0.55, 0.055, p.quick ** 0.7) : 2;
    if (f) p.rings.push({ f, t: 0, k: p.quick });
    p.on('chirp', { k: p.quick });
  }
  p.waves.forEach((w) => {
    const from = w.r;
    w.r += FAST * dt;
    p.bugs.forEach((b) => { const d = gap(w, b); if (d >= from && d < w.r && d < w.far) b.lit = Math.max(b.lit, 1 - 0.6 * (d / w.far)); });
  });
  p.waves = p.waves.filter((w) => w.r < w.far + 45);
  p.bugs.forEach((b) => { b.lit = Math.max(b === f ? 0.9 : 0, b.lit - dt * 0.55); });
  p.rings.forEach((r) => { r.t += (RING * dt) / Math.max(gap(p, r.f), 0.6); });
  p.rings = p.rings.filter((r) => r.t < 1 && r.f.alive).slice(-7);
}

/** The loud call that carries far. */
export function callOut(p) { p.waveIn = 1.2; shout(p, LOUD); p.bugs.forEach((b) => { if (gap(p, b) < LOUD) b.lit = Math.max(b.lit, 0.35); }); }

// ---- what is seen of it ----
const MOST = 40;
class Glints {
  constructor(group) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.lists = ['spot', 'look'].map((n) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, t); return t; });
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...U, uDot: { value: 0.001 } }, // how wide one point of the screen is at a metre
      transparent: true,
      depthWrite: false,
      vertexShader: `${COMMON}
        attribute vec4 spot, look; // place and size; kind (0 moth, 1 beetle, 2 a ring of sound), how loud its echo is, the ring round the one it wants, beat of its wings
        uniform float uDot;
        varying vec2 vUv; varying vec4 vL; varying vec3 vP; varying float vS;
        void main() {
          vec4 p = viewMatrix * vec4(spot.xyz, 1.0);
          float sound = step(1.5, look.x);
          float size = max(spot.w, -p.z * uDot * 5.0 * (1.0 - sound)); // far ones stay big enough to see
          float room = mix(4.0, 1.15, sound);
          vUv = position.xy * room; vL = look; vP = spot.xyz; vS = uDot * -p.z / size;
          p.xy += vUv * size;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `${COMMON}${LIGHT}
        varying vec2 vUv; varying vec4 vL; varying vec3 vP; varying float vS;
        float blob(vec2 p, vec2 r) { return smoothstep(1.25, 0.75, length(p / r)); }
        void main() {
          vec2 p = vUv; float r = length(p);
          vec3 tone = vec3(1.0, 0.76, 0.40);
          if (vL.x > 1.5) { // a ring of sound on its way
            float a = smoothstep(max(vS * 2.6, 0.10), 0.0, abs(r - 1.0)) * vL.y;
            if (a < 0.01) discard;
            gl_FragColor = vec4(mix(tone, vec3(1.0), 0.25) * a * 0.55, 0.0);
            return;
          }
          float x = abs(p.x), beat = 0.55 + 0.45 * vL.w;
          float body = max(blob(p - vec2(0.0, -0.10), vec2(0.17, 0.52)), blob(p - vec2(0.0, 0.42), vec2(0.17, 0.17)));
          float wing = vL.x < 0.5
            ? max(blob(mat2(0.86, 0.51, -0.51, 0.86) * vec2(x / beat - 0.50, p.y - 0.12), vec2(0.60, 0.27)), blob(vec2(x / beat - 0.36, p.y + 0.24), vec2(0.36, 0.28)))
            : max(blob(vec2(x - 0.17, p.y + 0.10), vec2(0.20, 0.44)), blob(mat2(0.9, 0.43, -0.43, 0.9) * vec2(x / beat - 0.55, p.y), vec2(0.55, 0.16)) * 0.55);
          float a = max(body, wing * 0.9);
          vec3 own = vL.x < 0.5 ? vec3(0.62, 0.50, 0.32) : vec3(0.36, 0.20, 0.10);
          vec3 seen = own * (uUp * 1.1 + uSunCol * 0.4) * (0.75 + 0.5 * body);
          vec3 c = mix(veil(seen, vP), tone * (0.7 + 0.9 * body) * vL.y * 1.5, uEars.x);
          float halo = exp(-r * r * 1.4) * vL.y * uEars.x * 0.5; // the glint
          float ring = smoothstep(max(vS * 2.2, 0.16), 0.0, abs(r - mix(3.6, 1.9, smoothstep(0.35, 1.0, vL.z)))) * step(0.01, vL.z) * (0.45 + 0.55 * step(0.95, vL.z));
          vec3 mark = mix(vec3(1.0, 0.86, 0.60), vec3(1.0, 0.62, 0.16), step(0.95, vL.z)) * (0.55 + 0.7 * uDay);
          a *= mix(1.0, clamp(vL.y * 1.6, 0.0, 1.0), uEars.x);
          vec3 sum = c * a * (1.0 - ring) + tone * halo * (1.0 - a) + mark * ring;
          float solid = max(a, ring * 0.8);
          if (solid + halo < 0.01) discard;
          gl_FragColor = vec4(sum, solid);
        }`,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 13;
    group.add(this.mesh);
  }

  draw(p, camera) {
    const [spot, look] = this.lists.map((l) => l.array);
    let n = 0;
    const put = (x, y, z, size, kind, lit, glow, beat) => { if (n >= MOST) return; spot.set([x, y, z, size], n * 4); look.set([kind, lit, glow, beat], n * 4); n += 1; };
    p.rings.forEach((r) => { const t = still ? 0.35 + 0.3 * (p.rings.indexOf(r) % 2) : r.t; put(lerp(p.x, r.f.x, t), lerp(p.y, r.f.y, t), lerp(p.z, r.f.z, t), 0.05 + 0.16 * t, 2, (0.35 + 0.65 * r.k) * smooth(0, 0.2, t) * (1 - 0.3 * t), 0, 0); });
    p.bugs.forEach((b) => put(b.x, b.y, b.z, b.kind === 'moth' ? 0.045 : 0.032, b.kind === 'moth' ? 0 : 1, still ? 0.75 : b.lit, b.glow, b.fall ? 0 : Math.sin(p.life.time * (b.kind === 'moth' ? 38 : 60) + b.seed * 9)));
    if (p.last?.alive && !p.last.bug && !p.last.swarm) put(p.last.x, p.last.y + 0.03, p.last.z, 0.05, 1, 0, p.last.glow, 0);
    this.mesh.material.uniforms.uDot.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / window.innerHeight;
    this.mesh.visible = n > 0;
    this.mesh.geometry.instanceCount = n;
    this.lists.forEach((l) => { l.clearUpdateRanges(); l.addUpdateRange(0, n * 4); l.needsUpdate = true; }); // eslint-disable-line no-param-reassign
  }
}

/** Every frame: how dark it is decides how much of the picture is heard and how much is seen. */
export function picture(p, dt, { g, view }) {
  if (p.glints?.group !== g.people.group) { p.glints = new Glints(g.people.group); p.glints.group = g.people.group; } // it is taken down with everything else of this day
  p.glints.draw(p, view.camera);
  const { uEars, uCall } = U;
  uEars.value.x = damp(uEars.value.x, 1 - smooth(0.12, 0.62, view.sky.day), 1.5, dt);
  uEars.value.y = still ? 1 : 0;
  uCall.value.forEach((c, i) => { const w = p.waves[i]; if (w) { c.set(w.x, w.y, w.z, w.r); } else c.w = -1; });
  uEars.value.z = damp(uEars.value.z, clamp(p.waves[0]?.far ?? FAR, 10, LOUD), 3, dt);
  if (still) uCall.value[0].set(p.x, p.y, p.z, 1);
}

export function hush() { U.uEars.value.x = 0; }
