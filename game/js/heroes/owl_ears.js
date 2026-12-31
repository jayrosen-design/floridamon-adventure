// What an owl hears: every animal nearby makes its small noises, and the longer the owl sits still and faces them, the better it knows where they come from.
import * as THREE from 'three';
import { COMMON, U } from '../light.js';
import { around, clamp, damp, smooth } from '../util.js';

const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const CALLS = { pig_frog: 34, southern_leopard_frog: 34, american_green_treefrog: 30 }; // m: how far the voice of a frog carries to an owl that sits still
const SOUND = 25; // m: the same for feet in dry leaves, and for a splash
const MOST = 60;

/** How well it can hear at all, 0 to 1: wind in the leaves and rain cover every small noise. */
export const quiet = (p) => (1 - 0.5 * smooth(0.45, 1.15, U.uWind.value.z)) * (1 - 0.6 * smooth(0.05, 0.6, p.rain));

/** Where it takes a sound to come from. As long as it is not sure, that is some way off the true place, and in a strike only a new noise can put it right. */
export function guess(p, c) {
  const off = (1 - c.sure) * clamp((p.state === 'swoop' ? p.gap : near(c.said, p)) * 0.27, 0.5, 6);
  const a = c.seed * 7;
  return { x: c.said.x + Math.sin(a) * off, y: c.said.y, z: c.said.z + Math.cos(a) * off };
}

/** Every step: who makes a noise, who of them is heard, and how sure the owl is of the place. */
export function listen(p, dt) {
  const { life } = p;
  const { rnd } = life;
  const calm = clamp(p.still / 0.8);
  const ears = quiet(p) * (p.air ? (p.state === 'swoop' ? 0.75 : 0.3) : 0.45 + 0.55 * calm); // its own wings are silent, but only sitting still it hears everything
  p.hears = damp(p.hears ?? 0, p.air ? 0 : calm * quiet(p), 2, dt);
  const face = p.air ? p.yaw : p.face;
  life.all.forEach((c) => {
    if (c.sure > 0) { c.sure = Math.max(0, c.sure - dt * (p.air && p.state !== 'swoop' ? 0.045 : 0.02)); if (life.time - c.heard > 9) c.sure = Math.max(0, c.sure - dt * 0.12); } // eslint-disable-line no-param-reassign
    const mine = c.hiss; // the young ones, the mate and whoever is dangerous are heard in owl_family.js
    if (mine || !p.can(c)) return;
    c.hush = (c.hush ?? rnd() * 3) - dt; // eslint-disable-line no-param-reassign
    if (c.hush > 0) return;
    const wet = c.h < -0.02;
    const moves = c.v > 0.03;
    const calls = CALLS[c.s.id] && !moves && c.state !== 'flee' && c.state !== 'sleep' && rnd() < 0.42;
    c.hush = moves ? rnd.range(0.55, 1.15) : rnd.range(1.6, 4.2); // eslint-disable-line no-param-reassign
    if (c.state === 'sleep') return; // who sleeps is safe from ears
    const d = near(c, p);
    const off = Math.abs(around(face, Math.atan2(c.x - p.x, c.z - p.z)));
    const front = smooth(1.7, 0.25, off);
    const reach = (calls ? CALLS[c.s.id] : SOUND * (moves ? 1 : 0.8) * (c.s.id === 'everglades_crayfish' ? 0.8 : 1)) * ears * (0.72 + 0.28 * front);
    if (d > reach || (life.time - (p.ear ?? -9) < 0.36 && c !== p.last)) return; // one small noise at a time, or nobody could tell them apart
    p.ear = life.time;
    const kind = calls ? 'call' : wet ? 'splash' : 'rustle'; // eslint-disable-line no-nested-ternary
    Object.assign(c, { said: { x: c.x, y: Math.max(c.y, wet ? 0 : c.y) + 0.04, z: c.z }, heard: life.time, sure: Math.min(1, (c.sure ?? 0) + (0.12 + 0.3 * front) * (0.55 + 0.45 * ears) * smooth(1.15, 0.35, d / reach)) });
    p.on('noise', { c, kind, d, off, loud: 1 - d / reach });
  });
}

// ---- made visible ----
const KIND = { wave: 0, way: 1, seat: 2, aim: 3, kin: 4, fear: 5 };

/** Soft pictures in the air: rings that spread from a sound, arcs round the owl's own head that point to it, the branch it will land on, and the spot it is sure of. All are one mesh. Sound passes through leaves, so nothing hides them. */
function film() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const lists = ['spot', 'look'].map((n) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, t); return t; });
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: U,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
    vertexShader: `${COMMON}
      attribute vec4 spot, look; // place and size; kind, age, strength, and how sure it is or which way it points
      varying vec2 vUv; varying vec4 vL;
      void main() {
        vUv = position.xy; vL = look;
        bool flat_ = look.x > 0.5 && look.x < 2.5 || look.x > 3.5;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 p = spot.xyz + (flat_ ? vec3(vUv.x, 0.0, vUv.y) : right * vUv.x + up * vUv.y) * spot.w;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `${COMMON}
      varying vec2 vUv; varying vec4 vL;
      void main() {
        float r = length(vUv);
        float px = length(vec2(dFdx(r), dFdy(r))) + 0.001;
        float lit = 0.30 + 0.80 * uDay;
        vec3 pale = vec3(0.62, 0.80, 1.0), gold = vec3(1.0, 0.72, 0.28);
        vec3 c; float a = 0.0;
        if (vL.x < 0.5) { // a noise: rings that spread out from it, w: how sure the owl is of the place
          for (int i = 0; i < 3; i += 1) {
            float at = vL.y * 1.3 - float(i) * 0.20;
            if (at > 0.0 && at < 1.0) a += smoothstep(0.055 + px, 0.0, abs(r - at)) * (1.0 - at) * (1.0 - 0.25 * float(i));
          }
          a += smoothstep(0.16 + px, 0.02, r) * (1.0 - vL.y) * 0.7;
          c = mix(pale, gold, smoothstep(0.55, 0.9, vL.w));
        } else if (vL.x < 1.5 || vL.x > 3.5) { // the way it came from, w: the angle
          float off = abs(atan(sin(atan(vUv.x, vUv.y) - vL.w), cos(atan(vUv.x, vUv.y) - vL.w)));
          for (int i = 0; i < 3; i += 1) {
            float at = 0.62 + 0.13 * float(i);
            float on = smoothstep(0.0, 0.18, vL.y - float(i) * 0.12) * smoothstep(1.0, 0.45, vL.y);
            a += smoothstep(0.030 + px, 0.006, abs(r - at)) * smoothstep(0.30 - 0.05 * float(i), 0.10, off) * on;
          }
          c = vL.x < 1.5 ? pale : vL.x < 4.5 ? vec3(1.0, 0.62, 0.55) : vec3(1.0, 0.16, 0.08);
        } else if (vL.x < 2.5) { // where it will land
          a = smoothstep(0.10 + px, 0.0, abs(r - 0.80)) * 0.8 + smoothstep(0.8, 0.0, r) * 0.12;
          c = pale;
        } else { // the spot it would strike at, w: how sure
          float turn = atan(vUv.y, vUv.x) + uTime * 0.4;
          float gap = smoothstep(0.35, 0.5, abs(fract(turn / 1.5708) - 0.5) * 2.0 + vL.w * 0.75);
          a = smoothstep(0.045 + px, 0.0, abs(r - mix(0.92, 0.50, vL.w))) * gap;
          c = mix(pale, gold, smoothstep(0.55, 0.9, vL.w));
        }
        a *= vL.z;
        if (a < 0.008) discard;
        gl_FragColor = vec4(c * lit, min(a, 1.0));
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 19;
  let n = 0;
  return {
    mesh,
    clear() { n = 0; },
    put(kind, x, y, z, size, age, strong, own) { if (n >= MOST) return; lists[0].array.set([x, y, z, size], n * 4); lists[1].array.set([KIND[kind], age, strong, own], n * 4); n += 1; },
    show() { g.instanceCount = n; mesh.visible = n > 0; lists.forEach((t) => { t.clearUpdateRanges(); t.addUpdateRange(0, n * 4); t.needsUpdate = true; }); }, // eslint-disable-line no-param-reassign
  };
}

let own = null; // made once, when an owl is first played

/** A noise becomes a ring where it seems to come from, and an arc on the side of the head that it reaches. */
export function mark(p, kind, c, loud, d = near(c, p)) {
  if (!own || own.rings.length > 40) return;
  const yaw = Math.atan2(c.x - p.x, c.z - p.z);
  if (kind === 'wave') { own.rings.push({ kind, ...guess(p, c), t: 0, long: 1.5, sure: c.sure, size: 0.55 + d * 0.035 + (1 - c.sure) * 0.6, strong: 0.35 + 0.5 * loud }); own.rings.push({ kind: 'way', yaw, t: 0, long: 1.3, strong: 0.25 + 0.6 * loud }); } else own.rings.push({ kind, yaw, t: 0, long: kind === 'fear' ? 2.6 : 1.8, strong: 0.5 + 0.5 * loud });
}

/** Every frame: draws the sounds of the last moments. */
export function see(dt, p, { g, view }) {
  own ??= { film: film(), rings: [] };
  const { group } = g.people;
  const { film: f } = own;
  if (f.mesh.parent !== group) { group.add(f.mesh); if (!view.extras.includes(f.mesh)) view.extras.push(f.mesh); own.rings = []; }
  f.clear();
  const head = p.y + (p.air ? 0.1 : 0.34);
  own.rings.forEach((r) => {
    r.t += dt / r.long; // eslint-disable-line no-param-reassign
    if (r.t >= 1) return;
    if (r.kind === 'wave') f.put('wave', r.x, r.y + 0.06, r.z, r.size, r.t, r.strong, r.sure); else f.put(r.kind, p.x, head, p.z, 0.62, r.t, r.strong, r.yaw);
  });
  own.rings = own.rings.filter((r) => r.t < 1);
  const at = p.state === 'swoop' ? p.aimAt : p.target && guess(p, p.target);
  p.aiming = damp(p.aiming ?? 0, at ? 1 : 0, 8, dt);
  if (at) own.at = { x: at.x, y: at.y, z: at.z };
  if (own.at && p.aiming > 0.03) f.put('aim', own.at.x, own.at.y + 0.05, own.at.z, 0.34 + near(own.at, p) * 0.02 + (1 - p.focus) * 0.5, 0, p.aiming * 0.8, clamp(p.focus));
  const seat = p.air && p.state === 'free' ? p.down ?? p.seat : null;
  if (seat) f.put('seat', seat.x, seat.y + 0.02, seat.z, 0.2 + near(seat, p) * 0.01, (p.t * 0.5) % 1, p.down ? 0.9 : 0.45, 0);
  f.show();
}
