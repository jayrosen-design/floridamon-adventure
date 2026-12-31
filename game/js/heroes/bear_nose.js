// The world as a bear smells it: threads of color that drift with the wind from every scent to its nose. Each food has a color of its own.
// p.larder: what there is to smell round it: { kind, x, y, z, left (bites), k (how strong its thread is) }. p.nose: 1 while it stands up and sniffs, fading afterwards.
import * as THREE from 'three';
import { COMMON, U } from '../light.js';
import { clamp, damp, smooth } from '../util.js';

/** id: its entry in the guide. smell: how far off a nose finds it in still air (m). tint: the color of its thread. feed: what one bite gives. sting: how angry one bite makes the wasps or bees. act: what the button says. zone: how high above the water it grows. */
export const SCENTS = {
  palmetto: { id: 'saw_palmetto', smell: 20, tint: [0.30, 0.95, 0.22], bites: 2, feed: 0.05, act: 'Pull', say: 'Green is palmetto. Pull out its soft white heart.' },
  blueberry: { id: 'shiny_blueberry', smell: 23, tint: [0.34, 0.42, 1.25], bites: 3, feed: 0.04, act: 'Eat', zone: [0.05, 9], say: 'Blue is ripe blueberries. In late May the first ones are sweet.' },
  blackberry: { id: 'sand_blackberry', smell: 23, tint: [0.80, 0.22, 1.15], bites: 3, feed: 0.04, act: 'Eat', zone: [0.06, 2], say: 'Purple is ripe blackberries.' },
  beetles: { id: 'bess_beetle', smell: 20, tint: [1.05, 0.58, 0.20], bites: 2, feed: 0.05, act: 'Roll', zone: [0.08, 9], say: 'Brown is a rotten log. Roll it over and lick up the beetles.' },
  ants: { id: 'florida_carpenter_ant', smell: 19, tint: [1.15, 0.30, 0.12], bites: 2, feed: 0.05, act: 'Roll', zone: [0.08, 9], say: 'Red is a log full of ants. Roll it over and lick them up.' },
  wasps: { id: 'southern_yellowjacket', smell: 24, tint: [1.20, 0.98, 0.08], bites: 3, feed: 0.06, act: 'Dig', sting: 0.36, zone: [0.12, 9], say: 'Yellow is a wasp nest in the ground. The grubs are fat, and the wasps sting.' },
  honey: { id: 'western_honey_bee', smell: 75, tint: [1.55, 0.98, 0.16], bites: 4, feed: 0.07, sting: 0.3, say: 'Gold is honey, high up in a hollow tree.' },
  trash: { smell: 90, tint: [1.50, 0.35, 0.80], bites: 3, feed: 0.2, act: 'Eat' },
  male: { smell: 75, tint: [0.75, 0.05, 0.05] },
  mark: { smell: 70, tint: [0.95, 0.95, 0.90] },
};

/** What grows and crawls where. */
const GROWS = {
  cypress: ['palmetto', 'palmetto', 'blackberry', 'blackberry', 'ants', 'ants', 'wasps'], // bess beetles live only in the northern half of Florida
  scrub: ['palmetto', 'palmetto', 'palmetto', 'blueberry', 'blueberry', 'ants'],
  other: ['palmetto', 'palmetto', 'blueberry', 'blueberry', 'beetles', 'ants', 'wasps'],
};
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Keeps food round the bear, wherever it goes. What was eaten stays eaten, and new food lies too far off to be seen coming. */
export function stock(p, from, to) {
  const { life, land } = p;
  p.larder = p.larder.filter((f) => f.stays || flat(f, p) < 95);
  const have = p.larder.filter((f) => f.left > 0 && !f.stays).map((f) => f.kind);
  (GROWS[life.place.id] ?? GROWS.other).forEach((kind) => {
    const i = have.indexOf(kind);
    if (i >= 0) { have.splice(i, 1); return; }
    const free = (x, z) => p.larder.every((f) => flat(f, { x, z }) > 6);
    const { bites: left, zone } = SCENTS[kind];
    if (kind === 'palmetto') { // the plants that really stand there
      const at = life.rnd.pick(life.tops(p.x, p.z, to, (k) => k.id === 'saw_palmetto').filter((t) => t.d > from && t.h > 0.03 && life.full(t) && free(t.fx, t.fz)));
      if (at) p.larder.push({ kind, left, x: at.fx, z: at.fz, h: at.h, key: at.key });
      return;
    }
    const at = land.find(life.rnd, p.x, p.z, from, to, (h, x, z) => h >= zone[0] && h <= zone[1] && free(x, z) && !land.clearOf({ x, z }, 0.9), 60);
    if (at) p.larder.push({ kind, left, x: at.x, z: at.z, h: at.h, turn: life.rnd() * 6.28 });
  });
}

/** How strong each scent is here: downwind of it the nose reaches farther, on the hind legs or up in a tree much farther, in the rain less far. */
export function sniff(p, dt) {
  const { x: wx, y: wz } = U.uWind.value;
  const keen = (1 + p.nose) * (p.perch ? 1.6 : 1) * (1 - 0.3 * p.rain);
  p.larder.forEach((f) => {
    const [dx, dz] = [p.x - f.x, p.z - f.z];
    const d = Math.hypot(dx, dz);
    const far = (f.smell ?? SCENTS[f.kind].smell) * keen * (1 + (0.4 * (dx * wx + dz * wz)) / Math.max(d, 1));
    f.k = damp(f.k ?? 0, f.left === 0 ? 0 : smooth(far, far * 0.8, d), 1.6, dt); // eslint-disable-line no-param-reassign
    if (f.k > 0.5 && !p.known[f.kind]) { p.known[f.kind] = true; p.on('smell', f); }
  });
}

// ---- the threads ----
const [MOST, EACH, LONG] = [12, 3, 96]; // scents at once, threads for each, and pieces of a thread
export class Threads {
  constructor(group) {
    const g = new THREE.InstancedBufferGeometry();
    const [spots, index] = [[], []];
    for (let i = 0; i <= LONG; i += 1) { spots.push(i / LONG, -1, 0, i / LONG, 1, 0); if (i < LONG) { const k = i * 2; index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(spots), 3));
    g.setIndex(index);
    this.lists = ['from', 'tint'].map((n) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(MOST * EACH * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, t); return t; });
    this.nose = { value: new THREE.Vector4() };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...U, uNose: this.nose },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `${COMMON}
        attribute vec4 from, tint; // where the scent starts and how strong it is; its color and a number of its own
        uniform vec4 uNose; // where the nose is, and when it was last there
        varying vec4 vC; varying vec3 vT;
        vec3 way(float t, float far) { // from the food to the nose, blown aside in the middle, in slow waves and small curls
          float loose = sin(t * 3.1416); float w = tint.w; float run = t * far;
          vec3 p = mix(from.xyz, uNose.xyz, t);
          vec2 across = normalize(vec2(uNose.z - from.z, from.x - uNose.x) + 1e-4);
          p.xz += uWind.xy * loose * min(far * 0.14, 3.0) * (0.5 + uWind.z);
          float turn = run * 1.25 - uTime * 1.1 + w * 4.0;
          p.xz += across * loose * (sin(run * 0.38 - uTime * 0.5 + w * 2.1) * 0.55 + sin(turn) * 0.17);
          p.y += loose * (0.30 + 0.02 * far + 0.22 * sin(run * 0.5 - uTime * 0.45 + w * 1.3) + 0.15 * cos(turn));
          p.y = max(p.y, max(landAt(p.xz), 0.0) + 0.3 * loose);
          return p;
        }
        void main() {
          float t = position.x; float far = distance(from.xz, uNose.xz);
          vec3 p = way(t, far); vec3 ahead = way(min(1.0, t + 0.01), far) - way(max(0.0, t - 0.01), far);
          vec3 eye = cameraPosition - p;
          float wide = (0.010 + 0.0021 * length(eye)) * (0.8 + 0.5 * sin(t * far * 0.7 + tint.w * 3.0));
          p += normalize(cross(ahead, eye) + 1e-5) * position.y * wide;
          vT = vec3(position.y, t * far, t);
          vC = vec4(tint.rgb, from.w * step(uTime - uNose.w, 0.4) * smoothstep(1.2, 4.0, length(eye))); // none of them lies across the picture
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `${COMMON}
        varying vec4 vC; varying vec3 vT;
        void main() {
          float puffs = 0.5 + 0.5 * sin(vT.y * 1.3 - uTime * 2.2); // it runs towards the nose
          float soft = 1.0 - abs(vT.x);
          float a = soft * soft * (3.0 - 2.0 * soft) * vC.a * (0.16 + 0.46 * puffs * puffs) * smoothstep(0.0, 0.06, vT.z) * smoothstep(1.0, 0.93, vT.z);
          if (a < 0.01) discard;
          gl_FragColor = vec4(mix(vC.rgb, vec3(1.0), 0.16) * (0.26 + 0.62 * uDay), a);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 19;
    group.add(this.mesh);
  }

  /** at: where the nose is. */
  draw(p, at) {
    const [from, tint] = this.lists;
    const list = p.larder.filter((f) => f.k > 0.02).sort((a, b) => b.k - a.k).slice(0, MOST);
    list.forEach((f, i) => {
      const near = clamp((flat(f, p) - 0.9) / 1.5); // it has arrived
      for (let n = 0; n < EACH; n += 1) {
        from.array.set([f.x, (f.y ?? f.h) + 0.25, f.z, f.k * near], (i * EACH + n) * 4);
        tint.array.set([...SCENTS[f.kind].tint, n * 1.7 + i * 0.9], (i * EACH + n) * 4);
      }
    });
    this.mesh.geometry.instanceCount = list.length * EACH;
    this.mesh.visible = list.length > 0;
    this.lists.forEach((t) => { t.needsUpdate = true; });
    this.nose.value.set(at.x, at.y, at.z, U.uTime.value);
  }
}
