// What the tongue of a snake finds: the trail that every animal leaves on the ground. Small arrows show which way it went, and the fresher they are the brighter they shine.
// p.trails: { c (who went there), kind, points: [{ x, z, y, turn, t (when) }] }. p.lick: the last flick of the tongue. p.scent: the trail under its head, { t, i (which arrow) }.
import * as THREE from 'three';
import { COMMON, U } from '../light.js';
import { around, clamp, smooth } from '../util.js';

const STEP = 0.17; // m from one arrow to the next
const MOST = 70; // arrows of one trail
const FAR = 9; // m that a flick of the tongue reaches
const [WAVE, STAY] = [6, 6]; // m/s at which a flick spreads, and seconds that what it finds stays lit
const FRESH = 50; // seconds until a trail is faint
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Colors and words for each kind of prey. */
export const SMELLS = {
  frog: { tint: [0.25, 1.05, 0.35], say: 'Green arrows: a frog came this way. The bright end of a trail is the fresh one.' },
  lizard: { tint: [1.25, 0.85, 0.15], say: 'Yellow arrows: a lizard ran here. It is quick, so come close slowly.' },
  mouse: { tint: [0.75, 0.40, 1.30], say: 'Purple arrows: a mouse. By day it sleeps in a burrow, and you fit through every door.' },
  snake: { tint: [1.35, 0.22, 0.12], say: 'Red arrows: another snake. Snakes are your favorite food.' },
};
const kindOf = (id) => (/frog/.test(id) ? 'frog' : /anole|lizard/.test(id) ? 'lizard' : /mouse/.test(id) ? 'mouse' : /snake|cottonmouth/.test(id) ? 'snake' : null); // eslint-disable-line no-nested-ternary

/** Where an animal has been before we came near: made up, but it leads to where it is now. */
function past({ land, rnd, time }, c, long) {
  const points = [];
  const pace = Math.max(c.s.walk, 0.1);
  let [x, z, a] = [c.den?.fx ?? c.x, c.den?.fz ?? c.z, c.den ? rnd() * 6.28 : c.yaw + Math.PI];
  let bend = 0;
  for (let d = 0; d < long; d += STEP) {
    points.unshift({ x, z, y: land.height(x, z), turn: a + Math.PI, t: time - 3 - (d / pace) * (c.den ? 0.6 : 0.8) });
    bend = clamp(bend + rnd.range(-0.12, 0.12), -0.22, 0.22);
    a += bend;
    const at = { x: x + Math.sin(a) * STEP, z: z + Math.cos(a) * STEP };
    if (land.height(at.x, at.z) < 0.03 || land.clearOf(at, 0.06)) { a += 0.9; bend = 0; }
    ({ x, z } = at);
  }
  return points;
}

/** A long trail from a spot to an animal, for somebody whom the day is about. */
function lead({ land, time }, c) {
  const { from } = c;
  const [dx, dz] = [c.x - from.x, c.z - from.z];
  const n = Math.min(MOST, Math.ceil(Math.hypot(dx, dz) / STEP));
  const spots = Array.from({ length: n + 1 }, (_, i) => { const k = i / n; const off = Math.sin(k * 3.14) * 0.12 * Math.sin(k * 9 + c.seed); const q = { x: from.x + dx * k - dz * off, z: from.z + dz * k + dx * off }; land.clearOf(q, 0.08); return q; });
  return spots.map((q, i) => { const b = spots[i + 1] ?? c; return { ...q, y: land.height(q.x, q.z), turn: i < n ? Math.atan2(b.x - q.x, b.z - q.z) : c.yaw, t: time - (n - i) * 1.1 }; });
}

/** Every animal that it eats lays a trail. */
export function follow(p, dt) {
  const { life } = p;
  p.scentAt = (p.scentAt ?? 0) - dt;
  if (p.scentAt > 0) return;
  p.scentAt = 0.25;
  life.all.forEach((c) => {
    if (!c.alive || (!p.s.eats.has(c.s.id) && c !== p.rival) || c.b || flat(c, p) > 30 || (c.air && !c.den)) return;
    let t = p.trails.find((q) => q.c === c);
    if (!t) { const kind = kindOf(c.s.id); if (!kind) return; t = { c, kind, points: c.from ? lead(life, c) : past(life, c, 6) }; p.trails.push(t); }
    const last = t.points.at(-1);
    const d = flat(c, last);
    if (c.den || c.h < 0 || d < STEP) return;
    if (d > 3) { t.points = past(life, c, 6); return; } // it was carried off, or came up somewhere else
    t.points.push({ x: c.x, z: c.z, y: c.h, turn: Math.atan2(c.x - last.x, c.z - last.z), t: life.time });
    if (t.points.length > MOST) t.points.shift();
  });
  p.trails = p.trails.filter((t) => t.c.alive && life.all.includes(t.c) && flat(t.c, p) < 45);
  // the trail under its head
  p.scent = null;
  let near = 0.5;
  if (!p.den) p.trails.forEach((t) => t.points.forEach((q, i) => { const d = flat(q, p); if (d < near) { near = d; p.scent = { t, i }; } }));
  if (p.scent && !p.smelled.has(p.scent.t.kind)) { p.smelled.add(p.scent.t.kind); p.on('trail', p.scent.t); }
}

/** Out with the tongue: a wave runs over the ground, and what it meets lights up. */
export function lick(p) { p.lick = { x: p.x, z: p.z, t: p.life.time }; p.on('lick'); }

/** How bright an arrow is, 0 to 1: what the last flick found, and whatever lies right before the head. */
export function shine(p, q) {
  const { lick: l, life: { time } } = p;
  const near = smooth(1.5, 0.5, flat(q, p)) * 0.75;
  let found = 0;
  if (l) { const d = flat(q, l); const since = time - l.t - d / WAVE; if (since > 0) found = smooth(FAR, FAR * 0.7, d) * smooth(STAY, STAY * 0.6, since) * (1 + 0.8 * smooth(0.5, 0, since)); }
  const fresh = 0.16 + 0.84 * Math.exp(-Math.max(0, time - q.t) / FRESH);
  return Math.max(near, found) * fresh;
}

/** The way that a trail goes from an arrow on: the next few arrows, for whoever follows it. */
export const ahead = ({ t, i }, n = 4) => t.points[Math.min(t.points.length - 1, i + n)];
/** Does the head point along the trail, or back to where it came from? */
export const right = (p) => p.scent && Math.cos(around(p.yaw, p.scent.t.points[p.scent.i].turn)) > 0;

const ROOM = 420;
/** The arrows on the ground. */
export class Arrows {
  constructor(group) {
    const g = new THREE.InstancedBufferGeometry();
    // two arms that meet in front, like the fork of a tongue turned round
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 0.45, 1, 0, -0.75, 1, 1, -1.2, -1, 0, -0.75, -1, 1, -1.2].map((v, i) => (i % 3 === 1 ? 0 : v))), 3));
    g.setIndex([0, 2, 3, 0, 3, 1, 0, 5, 4, 0, 1, 5]);
    this.lists = ['spot', 'tint'].map((n) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, t); return t; });
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...U },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `${COMMON}
        attribute vec4 spot, tint; // where it lies and which way it points; its color and how bright it is
        varying vec4 vC; varying vec2 vQ;
        void main() {
          float s = sin(spot.w), c = cos(spot.w); float size = 0.042 + 0.036 * min(tint.a, 1.0); // the fresher, the bigger
          vec2 q = position.xz * vec2(0.8, 1.0) * size;
          vec3 p = spot.xyz + vec3(c * q.x + s * q.y, 0.0, c * q.y - s * q.x);
          p.y = landAt(p.xz) + 0.018;
          vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.0);
          vec4 b = projectionMatrix * viewMatrix * vec4(p + normalize(cameraPosition - p) * 0.4, 1.0); // drawn a little nearer, so that no blade of grass hides it
          vC = tint; vQ = position.xz;
          gl_Position = vec4(a.xy, b.z / b.w * a.w, a.w);
        }`,
      fragmentShader: `${COMMON}
        varying vec4 vC; varying vec2 vQ;
        void main() {
          float a = pow(clamp(vC.a, 0.0, 1.0), 0.6) * smoothstep(1.05, 0.8, abs(vQ.x));
          if (a < 0.01) discard;
          gl_FragColor = vec4(mix(vC.rgb, vec3(1.0), (0.12 + 0.3 * max(vC.a - 0.7, 0.0)) * (1.0 - uDay)) * (0.42 + 0.22 * uDay), a * 0.97); // by day full colors, because pale ones are lost on white sand
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 19;
    group.add(this.mesh);
  }

  hide() { this.mesh.visible = false; }

  draw(p) {
    const [spot, tint] = this.lists;
    const { time } = p.life;
    let n = 0;
    if (!p.den) {
      p.trails.forEach(({ kind, points }) => points.forEach((q, i) => {
        if (n >= ROOM || flat(q, p) > FAR * 1.5) return;
        const run = 0.78 + 0.32 * Math.max(0, Math.sin(i * 0.8 - time * 5)) ** 2; // a ripple runs along it, the way the animal went
        const k = shine(p, q) * run;
        if (k < 0.02 || (flat(q, p) < 2.3 && p.coils.near(q.x, q.z)[0] < 0.09)) return; // not under its own body
        spot.array.set([q.x, q.y, q.z, q.turn], n * 4);
        tint.array.set([...SMELLS[kind].tint, k], n * 4);
        n += 1;
      }));
    }
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n) this.lists.forEach((t) => { t.clearUpdateRanges(); t.addUpdateRange(0, n * 4); t.needsUpdate = true; });
  }
}
