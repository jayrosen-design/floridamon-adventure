// What an osprey sees: fish as dark shapes and rings on the water, the spot it aims at, and an eye that follows it down.
import * as THREE from 'three';
import { COMMON, LIGHT, surface, U } from '../light.js';
import { clamp, damp, lerp, smooth, TAU } from '../util.js';
import { seaHeight } from '../water.js';

const MOST = 90;
const KIND = { fish: 0, ring: 1, aim: 2, foam: 3, shade: 4 };
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** How well a fish can be made out from the air, 0 to 1. Murky water hides it, wind and rain break up the surface, clouds take the light, the low sun blinds, and a bird that holds still sees more. */
export function visible(p, c) {
  const { life, life: { place: { water } } } = p;
  const deep = Math.max(0, life.sea(c.x, c.z) - c.y);
  const [dx, dy, dz] = [p.x - c.x, p.y - c.y, p.z - c.z];
  const far = Math.max(1, Math.hypot(dx, dy, dz));
  const cloud = U.uCloud.value;
  const sun = U.uSun.value;
  const mirrored = Math.max(0, (dy * sun.y - dx * sun.x - dz * sun.z) / far); // the sun in the mirror of the water
  const light = (1 - 0.45 * smooth(0.25, 1.05, U.uWind.value.z)) * (1 - 0.25 * smooth(0.4, 1, cloud)) * (1 - 0.5 * p.rain) * (1 - 0.6 * smooth(0.93, 0.995, mirrored) * (1 - cloud)) * smooth(0.05, 0.6, U.uDay.value);
  return clamp(Math.exp(-((deep / clamp(water.clear * 0.55, 1.15, 14)) ** 2)) * light * smooth(66, 34, far) * (1 + 0.4 * (p.steady ?? 0)));
}

/** Flat pictures on the water: fish, rings, the aim, foam and the shadow of the bird itself. All of them are one mesh. */
function film() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const lists = ['spot', 'look'].map((n) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, t); return t; });
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: U,
    transparent: true,
    depthWrite: false,
    vertexShader: `${COMMON}
      attribute vec4 spot, look; // place and direction; size, shape, strength, and a number of its own
      varying vec2 vUv; varying vec4 vL; varying vec3 vP; varying float vSeed;
      void main() {
        vUv = position.xz; vL = look; vSeed = spot.x * 0.7 + spot.z;
        float s = sin(spot.w), c = cos(spot.w);
        vP = spot.xyz + vec3(c * vUv.x + s * vUv.y, 0.0, c * vUv.y - s * vUv.x) * look.x;
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
      }`,
    fragmentShader: `${COMMON}${LIGHT}
      varying vec2 vUv; varying vec4 vL; varying vec3 vP; varying float vSeed;
      void main() {
        float r = length(vUv);
        float px = length(vec2(dFdx(r), dFdy(r))) + 0.0005;
        vec3 day = uUp + uSunCol * max(uSun.y, 0.0) * 0.5;
        vec3 c; float a;
        if (vL.y < 0.5) { // a fish: a dark back that bends as it swims, softer where it is deeper; now and then a flank flashes silver
          float v = vUv.y / 0.92;
          float u = vUv.x - 0.10 * sin(uTime * 5.0 + vL.w * 7.0 - v * 2.2) * (0.75 - v) * 0.6;
          float body = 0.20 * sqrt(max(0.0, 1.0 - pow((v - 0.12) / 0.86, 2.0)));
          float tail = v < -0.52 ? 0.02 + (-0.52 - v) * 0.52 : 0.0;
          float soft = mix(0.16, 0.05, vL.z) + px;
          float d = abs(u) - max(body, v > -1.0 ? tail : 0.0);
          a = smoothstep(soft, -soft, d) * smoothstep(1.0, 0.9, abs(vUv.y)) * vL.z;
          float flash = pow(max(sin(uTime * 0.9 + vL.w * 9.0), 0.0), 60.0) * smoothstep(0.02, -0.12, d);
          c = mix(uDeepLit * 0.06, day * 1.4, flash * 0.8);
        } else if (vL.y < 1.5) { // rings from a fish that came up, w: their age from 0 to 1
          float t = vL.w; a = 0.0;
          for (int i = 0; i < 3; i += 1) { float at = t * 1.25 - float(i) * 0.2; if (at > 0.0) a += (smoothstep(0.05 + px, 0.0, abs(r - at)) - 0.55 * smoothstep(0.05 + px, 0.0, abs(r - at + 0.07))) * smoothstep(1.0, 0.7, at); }
          c = a > 0.0 ? day * 1.15 : uDeepLit * 0.1; a = abs(a) * vL.z * (1.0 - t);
        } else if (vL.y < 2.5) { // where it aims, w: how sure
          float line = max(0.022, px * 1.3);
          float turn = atan(vUv.y, vUv.x) + uTime * 0.5;
          float gap = smoothstep(0.35, 0.5, abs(fract(turn / 1.5708) - 0.5) * 2.0 + vL.w * 0.75);
          float at = mix(0.94, 0.42, vL.w);
          a = smoothstep(line, line * 0.35, abs(r - at)) * gap * vL.z;
          c = mix(vec3(0.95), vec3(1.9, 1.05, 0.08), smoothstep(0.8, 0.95, vL.w)) * (0.35 + 0.75 * uDay);
        } else if (vL.y < 3.5) { // foam after the plunge, w: its age
          float t = vL.w;
          vec2 q = vP.xz + normalize(vUv + 0.001) * -sqrt(t) * 0.5;
          float n = texture2D(uNoise, q * 0.42).r * 0.45 + texture2D(uNoise, q * 1.3 + 0.3).g * 0.35 + texture2D(uNoise, q * 3.1).r * 0.2;
          float front = 0.16 + 0.72 * sqrt(t);
          float wave = smoothstep(0.14, 0.0, abs(r - front)) * (1.0 - t);
          float heart = smoothstep(front, front * 0.2, r) * (1.0 - 0.75 * t);
          a = smoothstep(0.62, 0.86, n + wave * 0.32 + heart * 0.42) * smoothstep(1.0, 0.8, r) * smoothstep(1.0, 0.55, t) * 0.8;
          c = day * (0.62 + 0.4 * n);
        } else { // the shadow of the bird itself, w: how far its wings are folded
          float u = abs(vUv.x) * (1.0 + 1.3 * vL.w), v = vUv.y - 0.1;
          float d = min(max(abs(v + 0.26 * u - 0.02) - 0.16 * (1.05 - 0.5 * u), u - 0.96), max(abs(vUv.x) - 0.075, abs(v + 0.08) - 0.42));
          a = smoothstep(0.10, -0.06, d) * vL.z;
          c = uDeepLit * 0.1;
        }
        if (a < 0.008) discard;
        gl_FragColor = vec4(veil(c, vP + vec3(0.0, 0.5, 0.0)), a);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 11; // just after the water
  let n = 0;
  return {
    mesh,
    clear() { n = 0; },
    put(kind, x, y, z, yaw, size, strong, own) { if (n >= MOST) return; lists[0].array.set([x, y, z, yaw], n * 4); lists[1].array.set([size, KIND[kind], strong, own], n * 4); n += 1; },
    show() { g.instanceCount = n; mesh.visible = n > 0; lists.forEach((t) => { t.clearUpdateRanges(); t.addUpdateRange(0, n * 4); t.needsUpdate = true; }); }, // eslint-disable-line no-param-reassign
  };
}

/** The crown of water that jumps up round a plunge: an open cup of streaks that rises, leans outwards and falls apart. */
function crown() {
  const g = new THREE.CylinderGeometry(1, 1, 1, 48, 6, true);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...U, uAge: { value: 1 }, uBig: { value: 1 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `${COMMON} uniform float uAge, uBig; varying vec3 vP; varying vec2 vUv; varying float vTop;
      void main() {
        vUv = uv; float a = uv.x * 6.2832;
        vTop = 0.45 + 0.75 * texture2D(uNoise, vec2(cos(a), sin(a)) * 0.13 + uBig).r + 0.35 * sin(a * 7.0 + uBig * 9.0) * texture2D(uNoise, vec2(sin(a), cos(a)) * 0.4).g;
        float up = uBig * 1.55 * vTop * 4.0 * uAge * (1.0 - uAge) * uv.y;
        float out_ = uBig * (0.22 + 0.75 * sqrt(uAge) + uv.y * uv.y * 1.5 * uAge);
        vP = (modelMatrix * vec4(sin(a) * out_, up - 0.03, cos(a) * out_, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
      }`,
    fragmentShader: `${COMMON}${LIGHT} uniform float uAge, uBig; varying vec3 vP; varying vec2 vUv; varying float vTop;
      void main() {
        vec2 q = vec2(vUv.x * 2.0, vUv.y * 0.35 - uAge * 0.5 + uBig);
        float n = texture2D(uNoise, q * vec2(3.0, 0.5)).r * 0.5 + texture2D(uNoise, q * vec2(9.0, 1.6)).g * 0.5; // long threads of water
        float a = smoothstep(0.30 + 0.35 * vUv.y + 0.32 * uAge, 0.72 + 0.2 * uAge, n + 0.18 * (1.0 - vUv.y)) * smoothstep(1.0, 0.75, vUv.y) * smoothstep(1.0, 0.7, uAge) * 0.8;
        if (a < 0.01) discard;
        vec3 day = uUp + uSunCol * max(uSun.y, 0.0) * 0.5;
        gl_FragColor = vec4(veil(mix(uDeepLit, day, 0.55 + 0.45 * n), vP + vec3(0.0, 0.3, 0.0)), a);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 12;
  return mesh;
}

/** A dead branch, for the nest. */
function twig() {
  const way = new THREE.CatmullRomCurve3([[-0.34, 0, 0], [-0.1, 0.02, 0.02], [0.12, -0.01, 0], [0.38, 0.05, -0.03]].map((v) => new THREE.Vector3(...v)));
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(way, 8, 0.011, 5), surface({
    vertex: 'varying vec3 vP, vN; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }',
    fragment: 'varying vec3 vP, vN;\n#ifndef CAST\nvoid main() { gl_FragColor = vec4(veil(shade(vec3(0.20, 0.16, 0.12), normalize(vN), vP, 0.9, 0.0, 1.0, 0.0, 1.0), vP), 1.0); }\n#else\nvoid main() { gl_FragColor = vec4(1.0 - gl_FragCoord.z); }\n#endif',
  }));
  mesh.frustumCulled = false;
  return mesh;
}

let own = null; // made once, when an osprey is first played

function water(dt, p, { g, view, sound }) {
  own ??= { film: film(), twig: twig(), crowns: [crown(), crown()] };
  const { group } = g.people;
  if (own.film.mesh.parent !== group) { group.add(own.film.mesh, own.twig, ...own.crowns); if (!view.extras.includes(own.film.mesh)) view.extras.push(own.film.mesh, ...own.crowns); own.rings = []; own.burst = null; }
  const { life } = p;
  const { film: f, rings } = own;
  f.clear();
  if (p.plunge) { own.burst = { ...p.plunge, t: 0 }; rings.push({ ...p.plunge, t: 0, long: 5, foam: true, size: 2.7 }); p.plunge = null; }
  if (own.burst) own.burst.t += dt;
  own.crowns.forEach((m, i) => { // the second one is thinner and jumps higher and later
    const age = own.burst ? (own.burst.t - i * 0.12) / (i ? 0.95 : 0.75) : 1;
    m.visible = age > 0 && age < 1; // eslint-disable-line no-param-reassign
    if (!m.visible) return;
    m.position.set(own.burst.x, life.sea(own.burst.x, own.burst.z), own.burst.z);
    m.material.uniforms.uAge.value = age; // eslint-disable-line no-param-reassign
    m.material.uniforms.uBig.value = own.burst.big * (i ? 0.62 : 1); // eslint-disable-line no-param-reassign
    if (i) m.scale.y = 1.3; // eslint-disable-line no-param-reassign
  });
  for (let i = rings.length - 1; i >= 0; i -= 1) {
    const r = rings[i];
    r.t += dt / r.long;
    if (r.t >= 1) rings.splice(i, 1); else f.put(r.foam ? 'foam' : 'ring', r.x, life.sea(r.x, r.z) + 0.02, r.z, 0, r.size, r.foam ? 1 : 0.62, r.t);
  }
  if (p.air) {
    life.all.forEach((c) => {
      if (c.s.kind !== 'fish' || !p.can(c)) return;
      const far = near(c, p);
      if (far > 60) return;
      const v = visible(p, c);
      const sea = life.sea(c.x, c.z);
      // fish that feed near the top leave rings, and those can be seen from further off
      c.stir = (c.stir ?? life.rnd() * 9) - dt; // eslint-disable-line no-param-reassign
      if (c.stir <= 0) { c.stir = life.rnd.range(5, 13); if (sea - c.y < 0.9 && p.rain < 0.3 && rings.length < 24) rings.push({ x: c.x, z: c.z, t: 0, long: 2.6, size: 1.5 }); } // eslint-disable-line no-param-reassign
      c.plain = damp(c.plain ?? 0, v, 3, dt); // eslint-disable-line no-param-reassign
      if (c.plain < 0.05) return;
      // larger than life from high up, as sharp eyes would have it, most of all on a narrow screen; true again on the way down
      const high = smooth(3, 22, Math.hypot(far, p.y));
      const long = Math.max(Math.max(...view.herd.kinds[c.s.id].head.size) * c.size * 0.5, 0.17 * high);
      const more = 1 + (view.camera.aspect < 0.8 ? 1.9 : 1.3) * high;
      f.put('fish', c.x, Math.min(sea - 0.01, c.y + long * 0.35), c.z, c.yaw, long * more, clamp(c.plain * 1.15) * 0.8, c.seed % 6.28);
    });
    const dive = p.state === 'dive';
    const { uSun: { value: sun }, uCloud: { value: cloud } } = U;
    const cast = smooth(0.25, 0.6, sun.y) * (1 - smooth(0.3, 0.8, cloud)) * smooth(45, 12, p.y);
    if (cast > 0.03) { const [sx, sz] = [p.x - (sun.x / sun.y) * p.y, p.z - (sun.z / sun.y) * p.y]; if (p.land.height(sx, sz) < -0.15) f.put('shade', sx, life.sea(sx, sz) + 0.01, sz, p.yaw, 0.85, cast * 0.5, dive ? 1 : 0); }
    const at = dive ? p.aimAt : p.target;
    p.aiming = damp(p.aiming ?? 0, at ? 1 : 0, 8, dt);
    if (at) own.at = at;
    if (own.at && p.aiming > 0.03) f.put('aim', own.at.x, life.sea(own.at.x, own.at.z) + 0.04, own.at.z, 0, dive ? 0.9 : lerp(1.7, 1.15, p.focus) * (1 + p.y * 0.015), p.aiming * 0.85, dive ? 1 : clamp(p.focus));
    if (at && p.focus > 0.9 && !p.ready) { p.ready = true; sound.tone(920, 1240, 0.12, 0.09, 0, 'sine'); } else if (!at || p.focus < 0.6) p.ready = false;
  }
  f.show();
  own.twig.visible = Boolean(p.stick);
  if (p.stick) { own.twig.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ'); own.twig.position.set(0, -0.155, -0.15).applyEuler(own.twig.rotation).add(p); }
}

/** Where the eye should be, seen from the bird: how far behind, how high, what it looks at (ahead, up), how wide, and how fast it gets there. */
function wish(p, follow) {
  const high = smooth(3, 18, p.y);
  const { steady = 0 } = p;
  if (p.state === 'dive') {
    const fast = clamp(-p.vy / 20);
    const d = near(p.aimAt, p);
    const low = smooth(9, 1, p.y); // near the water the shore comes into view again
    return { far: lerp(2.4, 3.2, low), up: lerp(3.4, 1.5, low), look: [d * 0.8 + 0.3 + 1.5 * low, -p.y * lerp(0.8, 0.45, low)], fov: 44 + 34 * fast * fast, rate: 5 };
  }
  if (p.state === 'wet') return { far: 3.1, up: 0.95, look: [0.2, 0.25], fov: 58, rate: p.t < 0.25 ? 9 : 3.5 };
  if (p.perch) return { far: 2.5, up: 0.95, look: [0.4, 0.2], fov: 52, rate: 2.6 };
  if (p.rising > 0) return { far: 3.2, up: 0.8, look: [0.6, 0.25], fov: 58, rate: 2.4 };
  if (p.landing) return { far: 3.7, up: 1.5, look: [1.4, -0.2], fov: 56, rate: 2.4 };
  const home = p.fish || p.stick ? 0.35 : 1; // on the way home it looks ahead, not down
  const glide = { far: 4.3, up: lerp(1.25, 2.1, high * home), look: [lerp(3, 10, high), -p.y * 0.23 * high * home], fov: 57 + 5 * clamp(p.v / 11), rate: 2.2 };
  if (steady < 0.02) return glide;
  // over a fish it looks almost straight down past the bird, and closer the higher it is: the sharp eyes of a hawk
  const at = p.target ? near(p.target, p) * Math.cos(Math.atan2(p.target.x - p.x, p.target.z - p.z) - follow.view) : p.y * 0.3;
  const lean = Math.atan2(p.y, at) - 0.24;
  const hover = { far: Math.cos(lean) * 4.9, up: Math.sin(lean) * 4.9, look: [at * 0.72, -p.y * 0.72], fov: clamp(114.6 * Math.atan(9.5 / (p.y + 4)), 32, 50) };
  const k = smooth(0, 1, steady);
  return { far: lerp(glide.far, hover.far, k), up: lerp(glide.up, hover.up, k), look: [lerp(glide.look[0], hover.look[0], k), lerp(glide.look[1], hover.look[1], k)], fov: lerp(glide.fov, hover.fov, k), rate: 3 };
}

function eye(dt, p, { view, follow }) {
  const { camera } = view;
  const tall = camera.aspect < 0.8;
  const w = wish(p, follow);
  const far = w.far * (tall ? 1.2 : 1) * clamp((follow.near ?? 1) + 0.15);
  const [s, k] = [Math.sin(follow.view), Math.cos(follow.view)];
  const up = w.up + far * Math.sin(follow.tilt);
  const flat = far * Math.cos(follow.tilt);
  const want = [-s * flat, up, -k * flat, s * w.look[0], w.look[1], k * w.look[0], w.fov + (tall ? 9 : 0)];
  if (!p.eye) p.eye = want; else p.eye = p.eye.map((v, i) => damp(v, want[i], w.rate * (i > 2 && i < 6 ? 1.25 : 1), dt));
  const [x, y, z, lx, ly, lz, fov] = p.eye;
  const at = camera.position.set(p.x + x, p.y + y, p.z + z);
  const ground = p.land.height(at.x, at.z);
  at.y = Math.max(at.y, ground + 0.5, seaHeight(at.x, at.z, -ground) + 0.3);
  if (follow.shake > 0) { const j = follow.shake ** 2 * 0.09; at.x += Math.sin(p.life.time * 71) * j; at.y += Math.sin(p.life.time * 57) * j * 0.7; }
  camera.fov = fov;
  camera.lookAt(p.x + lx, p.y + ly + 0.1, p.z + lz);
  view.under = false; // eslint-disable-line no-param-reassign
}

/** Every frame: water, eye, wind in the ears and what rises in warm air. */
export function watch(dt, p, game) {
  const { sound, effects, tell } = game;
  water(dt, p, game);
  eye(dt, p, game);
  if (!p.air) { if (p.wetness > 0.3 && Math.random() < dt * 5) effects.add('drop', p.x + (Math.random() - 0.5) * 0.3, p.y + 0.1, p.z + (Math.random() - 0.5) * 0.3, { size: 0.012 }); return; }
  p.gust = (p.gust ?? 0) - dt;
  if (p.gust <= 0 && p.state !== 'wet') {
    const fast = clamp(Math.hypot(p.v, p.vy) / 23);
    p.gust = 0.2;
    sound.burst({ type: 'bandpass', from: 260 + 1500 * fast, to: 300 + 1900 * fast, q: 0.7, long: 0.42, loud: 0.015 + 0.42 * fast ** 3, attack: 0.16 });
  }
  if (p.state === 'dive' && Math.random() < dt * 45) { const a = Math.random() * TAU; const r = 0.8 + Math.random() * 1.8; effects.add('dust', p.x + Math.sin(a) * r, p.y - 4 - Math.random() * 3, p.z + Math.cos(a) * r, { size: 0.03, vy: 3, fall: 0, life: 0.7, tone: 1, strong: 0.9 }); } // specks in the air rush past
  if (p.wetness > 0.2 && Math.random() < dt * 14 * p.wetness) effects.add('drop', p.x + (Math.random() - 0.5) * 0.7, p.y - 0.1, p.z + (Math.random() - 0.5) * 0.7, { size: 0.014, vx: Math.sin(p.yaw) * p.v * 0.6, vz: Math.cos(p.yaw) * p.v * 0.6, life: 1.4 });
  if (p.lift > 0.7 && p.state === 'free') {
    if (Math.random() < dt * 9 * p.lift) { const a = Math.random() * TAU; const r = 1.5 + Math.random() * 5; effects.add('dust', p.x + Math.sin(a) * r + Math.sin(p.yaw) * 5, p.y - 1.5 + Math.random() * 2, p.z + Math.cos(a) * r + Math.cos(p.yaw) * 5, { size: 0.05, vy: p.lift + 1.2, fall: 0, life: 1.8, tone: 1, strong: 0.7 }); }
    if (p.vy > 0.4 && !p.landing) tell('warm', 'Warm air rises over the sunny land. Circle in it and it lifts you for free.', { long: 5500 });
  }
}
